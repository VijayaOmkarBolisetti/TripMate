import "server-only";
import { z } from "zod";
import { ApiError, notFound } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import type { ActivityInput, activityUpdateSchema, reorderSchema } from "@/lib/validation/trip";
import { slotForTime } from "@/services/itinerary/context";
import { legMode, recomputeDayLegs } from "@/services/itinerary/generate";
import { optimizeOrder } from "@/services/routes";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

// User edits to an itinerary. Every edit marks the day as user-modified so that regenerating
// other days (or the whole trip with "keep my edits") never overwrites it.

async function ownedDay(userId: string, dayId: string) {
  const day = await prisma.itineraryDay.findFirst({ where: { id: dayId, trip: { userId, deletedAt: null } }, include: { trip: { include: { preference: true } } } });
  if (!day) throw notFound("Day");
  return day;
}

async function ownedActivity(userId: string, activityId: string) {
  const activity = await prisma.activity.findFirst({
    where: { id: activityId, day: { trip: { userId, deletedAt: null } } },
    include: { day: { include: { trip: { include: { preference: true } } } } },
  });
  if (!activity) throw notFound("Activity");
  return activity;
}

const modeOf = (trip: { preference: { transportModes: string[] } | null }) =>
  legMode({ preference: trip.preference ? { interests: [], accommodationTypes: [], dietary: [], allergies: null, notes: null, transportModes: trip.preference.transportModes } : null });

async function touchDay(dayId: string) {
  await prisma.itineraryDay.update({ where: { id: dayId }, data: { userModified: true } });
}

export async function addActivity(userId: string, input: ActivityInput): Promise<string> {
  const day = await ownedDay(userId, input.dayId);
  const count = await prisma.activity.count({ where: { dayId: day.id } });
  if (count >= 40) throw new ApiError(400, "A day can hold at most 40 activities", "too_many");

  let placeId: string | null = null;
  const hasCoords = input.latitude != null && input.longitude != null;
  if (input.place && hasCoords) {
    const data = {
      name: input.name,
      category: input.category,
      latitude: input.latitude!,
      longitude: input.longitude!,
      address: input.address ?? null,
      imageUrl: input.place.imageUrl ?? null,
      website: input.place.website ?? null,
      wikipediaUrl: input.place.wikipediaUrl ?? null,
      openingHours: input.place.openingHours ?? null,
    };
    const place = await prisma.place.upsert({
      where: { provider_providerRef: { provider: input.place.provider, providerRef: input.place.providerRef } },
      update: data,
      create: { provider: input.place.provider, providerRef: input.place.providerRef, ...data },
      select: { id: true },
    });
    placeId = place.id;
  }

  const activity = await prisma.activity.create({
    data: {
      dayId: day.id,
      placeId,
      order: count,
      timeSlot: slotForTime(input.startTime ?? null),
      name: input.name,
      description: input.description ?? null,
      category: input.category,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      address: input.address ?? null,
      startTime: input.startTime ?? null,
      endTime: input.endTime ?? null,
      durationMinutes: input.durationMinutes ?? null,
      estimatedCost: input.estimatedCost ?? null,
      currency: input.estimatedCost != null ? day.trip.currency : null,
      // Picked from a provider result → verified; typed in by hand → user-entered.
      sourceStatus: placeId ? "VERIFIED" : "USER",
      isUserModified: true,
    },
  });
  await touchDay(day.id);
  if (hasCoords) await recomputeDayLegs(day.id, modeOf(day.trip));
  return activity.id;
}

export async function updateActivity(userId: string, activityId: string, input: z.infer<typeof activityUpdateSchema>): Promise<void> {
  const activity = await ownedActivity(userId, activityId);
  const movedDay = input.dayId && input.dayId !== activity.dayId ? await ownedDay(userId, input.dayId) : null;
  if (movedDay && movedDay.tripId !== activity.day.tripId) throw new ApiError(400, "Activities cannot move to another trip", "bad_day");

  const coordsChanged = (input.latitude !== undefined && input.latitude !== activity.latitude) || (input.longitude !== undefined && input.longitude !== activity.longitude);
  const startTime = input.startTime === undefined ? activity.startTime : input.startTime;
  await prisma.activity.update({
    where: { id: activityId },
    data: {
      dayId: movedDay?.id,
      order: movedDay ? await prisma.activity.count({ where: { dayId: movedDay.id } }) : undefined,
      name: input.name,
      description: input.description,
      category: input.category,
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      startTime: input.startTime,
      endTime: input.endTime,
      durationMinutes: input.durationMinutes,
      estimatedCost: input.estimatedCost,
      currency: input.estimatedCost != null ? activity.day.trip.currency : input.estimatedCost === null ? null : undefined,
      timeSlot: slotForTime(startTime ?? null),
      // Hand-edited coordinates or names are no longer a provider-verified record.
      ...(coordsChanged || (input.name && input.name !== activity.name) ? { sourceStatus: "USER" as const, placeId: null } : {}),
      isUserModified: true,
    },
  });
  await touchDay(activity.dayId);
  const mode = modeOf(activity.day.trip);
  if (movedDay) {
    await touchDay(movedDay.id);
    await recomputeDayLegs(movedDay.id, mode);
    await recomputeDayLegs(activity.dayId, mode);
  } else if (coordsChanged) {
    await recomputeDayLegs(activity.dayId, mode);
  }
}

export async function removeActivity(userId: string, activityId: string): Promise<void> {
  const activity = await ownedActivity(userId, activityId);
  await prisma.activity.delete({ where: { id: activityId } });
  const remaining = await prisma.activity.findMany({ where: { dayId: activity.dayId }, orderBy: { order: "asc" }, select: { id: true } });
  await prisma.$transaction(remaining.map((entry, order) => prisma.activity.update({ where: { id: entry.id }, data: { order } })));
  await touchDay(activity.dayId);
  await recomputeDayLegs(activity.dayId, modeOf(activity.day.trip));
}

const toMinutes = (time: string) => Number.parseInt(time.slice(0, 2), 10) * 60 + Number.parseInt(time.slice(3, 5), 10);
const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * After the order of a day changes, clock times would otherwise run backwards. This re-flows them:
 * the day keeps its earliest start, each stop keeps its length, and gaps are the routed travel time.
 * Days without any timed stop are left alone. Stops that would run past midnight lose their times.
 */
async function retimeDay(dayId: string): Promise<void> {
  const activities = await prisma.activity.findMany({ where: { dayId }, orderBy: { order: "asc" } });
  const starts = activities.flatMap((activity) => (activity.startTime ? [toMinutes(activity.startTime)] : []));
  if (!starts.length) return;
  let cursor = Math.min(...starts);
  const updates = activities.map((activity, index) => {
    const length = activity.durationMinutes ?? (activity.startTime && activity.endTime ? toMinutes(activity.endTime) - toMinutes(activity.startTime) : 60);
    const travel = index === 0 ? 0 : Math.ceil((activity.travelSeconds ?? 600) / 300) * 5;
    const start = cursor + travel;
    const end = start + Math.max(15, length);
    cursor = end;
    const fits = end <= 23 * 60 + 55;
    const startTime = fits ? toClock(start) : null;
    return prisma.activity.update({ where: { id: activity.id }, data: { startTime, endTime: fits ? toClock(end) : null, timeSlot: slotForTime(startTime) } });
  });
  await prisma.$transaction(updates);
}

export async function reorderActivities(userId: string, tripId: string, input: z.infer<typeof reorderSchema>): Promise<void> {
  const trip = toTripDTO(await getOwnedTrip(userId, tripId));
  const dayIds = new Set(trip.days.map((day) => day.id));
  const activityIds = new Set(trip.days.flatMap((day) => day.activities.map((activity) => activity.id)));
  const seen = new Set<string>();
  for (const day of input.days) {
    if (!dayIds.has(day.dayId)) throw new ApiError(400, "Unknown day in reorder request", "bad_day");
    for (const id of day.activityIds) {
      if (!activityIds.has(id) || seen.has(id)) throw new ApiError(400, "Unknown or duplicated activity in reorder request", "bad_activity");
      seen.add(id);
    }
  }
  await prisma.$transaction([
    ...input.days.flatMap((day) => day.activityIds.map((id, order) => prisma.activity.update({ where: { id }, data: { dayId: day.dayId, order } }))),
    prisma.itineraryDay.updateMany({ where: { id: { in: input.days.map((day) => day.dayId) } }, data: { userModified: true } }),
  ]);
  const mode = legMode(trip);
  for (const day of input.days) {
    await recomputeDayLegs(day.dayId, mode);
    await retimeDay(day.dayId);
  }
}

/** Reorders a day's located stops into the shortest route. The first stop stays first. */
export async function optimizeDay(userId: string, dayId: string): Promise<{ changed: boolean; savedSeconds: number | null }> {
  const day = await ownedDay(userId, dayId);
  const activities = await prisma.activity.findMany({ where: { dayId }, orderBy: { order: "asc" } });
  const located = activities.filter((activity) => activity.latitude != null && activity.longitude != null);
  if (located.length < 3) throw new ApiError(400, "At least three stops with a map location are needed to optimise a route.", "too_few");

  const mode = modeOf(day.trip);
  const before = located.reduce((sum, activity) => sum + (activity.travelSeconds ?? 0), 0);
  const result = await optimizeOrder(located.map((activity) => ({ lat: activity.latitude!, lng: activity.longitude! })), mode);
  const reordered = result.order.map((index) => located[index]);
  const changed = reordered.some((activity, index) => activity.id !== located[index].id);
  if (!changed) return { changed: false, savedSeconds: 0 };

  // Stops without a location keep their relative slot; located stops are rewritten in the new order.
  const queue = [...reordered];
  const finalOrder = activities.map((activity) => (activity.latitude != null && activity.longitude != null ? queue.shift()! : activity));
  await prisma.$transaction([
    ...finalOrder.map((activity, order) => prisma.activity.update({ where: { id: activity.id }, data: { order } })),
    prisma.itineraryDay.update({ where: { id: dayId }, data: { userModified: true } }),
  ]);
  await recomputeDayLegs(dayId, mode);
  await retimeDay(dayId);
  return { changed: true, savedSeconds: before ? Math.max(0, before - result.durationSeconds) : null };
}
