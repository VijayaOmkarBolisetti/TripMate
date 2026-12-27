import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/lib/api";
import type { AiProviderName } from "@/lib/env";
import { nameSimilarity } from "@/lib/geo";
import { parseISODate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { AiUnavailableError, activeAiProvider } from "@/services/ai/provider";
import { buildPlanningContext, findCandidate, type Candidate, type DaySlot, type PlannedActivity, type PlannedDay, type PlanningContext } from "@/services/itinerary/context";
import { planDaysWithAi, replaceActivityWithAi } from "@/services/itinerary/planner-ai";
import { planDayWithRules, replacementWithRules } from "@/services/itinerary/planner-rules";
import { verifyPlace } from "@/services/places";
import { wikiSummary } from "@/services/places/wikipedia";
import { computeRoute } from "@/services/routes";
import { getOwnedTrip, toTripDTO } from "@/services/trips";
import type { PlaceResult, TravelMode, TripDTO } from "@/types";

export interface GenerationResult {
  source: AiProviderName;
  warnings: string[];
}

const CHUNK_DAYS = 6;
const MAX_VERIFY_LOOKUPS = 12;

/** Travel mode used for legs between stops, derived from the traveller's transport preferences. */
export function legMode(trip: Pick<TripDTO, "preference">): Exclude<TravelMode, "transit"> {
  const modes = trip.preference?.transportModes ?? [];
  if (modes.length && modes.every((mode) => mode === "walking" || mode === "public_transport")) return "walking";
  return "driving";
}

async function upsertPlace(place: PlaceResult): Promise<string> {
  const data = {
    name: place.name,
    category: place.category,
    latitude: place.latitude,
    longitude: place.longitude,
    address: place.address ?? null,
    imageUrl: place.imageUrl ?? null,
    website: place.website ?? null,
    wikipediaUrl: place.wikipediaUrl ?? null,
    openingHours: place.openingHours ?? null,
    rating: place.rating ?? null,
    fetchedAt: new Date(),
  };
  const record = await prisma.place.upsert({
    where: { provider_providerRef: { provider: place.provider, providerRef: place.providerRef } },
    update: data,
    create: { provider: place.provider, providerRef: place.providerRef, ...data },
    select: { id: true },
  });
  return record.id;
}

type ActivityRow = Omit<Prisma.ActivityUncheckedCreateInput, "dayId">;

interface ResolveBudget {
  lookupsLeft: number;
}

/** Matches a planned activity to a real provider place. Returns null when it cannot be verified. */
async function resolvePlace(context: PlanningContext, slot: DaySlot, activity: PlannedActivity, budget: ResolveBudget): Promise<PlaceResult | null> {
  const destination = context.destinations[slot.destinationIndex];
  const all = context.destinations.flatMap((entry) => entry.candidates);
  const lower = activity.name.toLowerCase();

  const exact = all.find((candidate) => candidate.place.name.toLowerCase() === lower);
  if (exact) return exact.place;
  const byId: Candidate | undefined = findCandidate(context, activity.candidateId);
  if (byId && nameSimilarity(byId.place.name, activity.name) >= 0.5) return byId.place;
  const fuzzy = destination.candidates.find((candidate) => nameSimilarity(candidate.place.name, activity.name) >= 0.8);
  if (fuzzy) return fuzzy.place;

  if (budget.lookupsLeft <= 0) return null;
  budget.lookupsLeft -= 1;
  return verifyPlace(activity.name, { lat: destination.destination.latitude, lng: destination.destination.longitude });
}

/** Turns planned activities into rows: verified coordinates from providers, legs from the routing service. */
async function materializeDay(context: PlanningContext, slot: DaySlot, day: PlannedDay, budget: ResolveBudget): Promise<ActivityRow[]> {
  const { trip } = context;
  const rows: ActivityRow[] = [];
  const seen = new Set<string>();

  for (const activity of day.activities) {
    const place = await resolvePlace(context, slot, activity, budget);
    const name = place?.name ?? activity.name;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    rows.push({
      order: rows.length,
      placeId: place ? await upsertPlace(place) : null,
      timeSlot: activity.timeSlot,
      name,
      description: activity.description ?? place?.description ?? null,
      category: activity.category,
      // Coordinates and address only ever come from a provider record.
      latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null,
      address: place?.address ?? null,
      startTime: activity.startTime,
      endTime: activity.endTime,
      durationMinutes: activity.durationMinutes,
      estimatedCost: activity.estimatedCost,
      currency: activity.estimatedCost != null ? trip.currency : null,
      recommendedVisitTime: activity.recommendedVisitTime,
      reasonToVisit: activity.reasonToVisit,
      rainAlternative: activity.rainAlternative,
      sourceStatus: place ? "VERIFIED" : "UNVERIFIED",
    });
  }
  await attachLegs(rows, legMode(trip));
  return rows;
}

/** Fills travelMeters/travelSeconds for each located stop from the routing provider. Leaves nulls on failure. */
export async function attachLegs<T extends { latitude?: number | null; longitude?: number | null; travelMode?: string | null; travelMeters?: number | null; travelSeconds?: number | null; travelSource?: string | null }>(
  rows: T[],
  mode: Exclude<TravelMode, "transit">,
): Promise<void> {
  for (const row of rows) {
    row.travelMode = null;
    row.travelMeters = null;
    row.travelSeconds = null;
    row.travelSource = null;
  }
  const located = rows.filter((row) => row.latitude != null && row.longitude != null);
  if (located.length < 2) return;
  try {
    const route = await computeRoute(located.map((row) => ({ lat: row.latitude!, lng: row.longitude! })), mode, false);
    route.legs.forEach((leg, index) => {
      const target = located[index + 1];
      if (!target) return;
      target.travelMode = mode;
      target.travelMeters = leg.distanceMeters;
      target.travelSeconds = leg.durationSeconds;
      target.travelSource = route.provider;
    });
  } catch (error) {
    console.warn("[itinerary] could not compute legs", error instanceof Error ? error.message : error);
  }
}

async function saveDay(trip: TripDTO, slot: DaySlot, day: PlannedDay, rows: ActivityRow[]) {
  const destination = trip.destinationList[slot.destinationIndex];
  const costs = rows.map((row) => (row.estimatedCost == null ? null : Number(row.estimatedCost)));
  const summed = costs.some((cost) => cost != null) ? costs.reduce<number>((total, cost) => total + (cost ?? 0), 0) : null;
  await prisma.$transaction([
    prisma.itineraryDay.deleteMany({ where: { tripId: trip.id, dayNumber: slot.dayNumber } }),
    prisma.itineraryDay.create({
      data: {
        tripId: trip.id,
        destinationId: destination?.id ?? null,
        dayNumber: slot.dayNumber,
        date: parseISODate(slot.date),
        title: day.title,
        summary: day.summary,
        estimatedCost: day.estimatedCost ?? summed,
        weatherNote: day.weatherNote,
        userModified: false,
        activities: { create: rows },
      },
    }),
  ]);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

function describeAiFailure(error: unknown): string {
  const reason = error instanceof Error ? error.message : "unknown error";
  if (/429|quota|rate limit/i.test(reason)) return "The AI provider's free quota or rate limit was reached";
  if (/401|403|rejected|API key/i.test(reason)) return "The AI API key was rejected";
  return "The AI provider could not produce a valid plan";
}

/**
 * Generates the itinerary for a trip.
 * - `dayNumbers`: only these days are (re)built; every other day is left untouched.
 * - `keepEdited`: when rebuilding the whole trip, days the user has edited are preserved.
 */
export async function generateItinerary(userId: string, tripId: string, options: { dayNumbers?: number[]; keepEdited?: boolean } = {}): Promise<GenerationResult> {
  const record = await getOwnedTrip(userId, tripId);
  const trip = toTripDTO(record);
  if (!trip.destinationList.length) throw new ApiError(400, "Add at least one destination before generating an itinerary", "no_destination");

  const context = await buildPlanningContext(trip);
  const warnings = context.destinations.flatMap((destination) => destination.warnings);
  const totalCandidates = context.destinations.reduce((sum, destination) => sum + destination.candidates.length, 0);
  if (!totalCandidates && activeAiProvider() === "rules") {
    throw new ApiError(502, "No places could be loaded from the map provider for this destination. Please try again in a minute.", "no_places");
  }

  const keepEdited = options.keepEdited ?? true;
  const isFull = !options.dayNumbers;
  const editedDays = new Set(trip.days.filter((day) => day.userModified).map((day) => day.dayNumber));
  const targetSlots = context.slots.filter((slot) => (options.dayNumbers ? options.dayNumbers.includes(slot.dayNumber) : !(keepEdited && editedDays.has(slot.dayNumber))));
  if (!targetSlots.length) throw new ApiError(400, "There are no days to generate. Every day has been edited — choose to rebuild all days instead.", "nothing_to_generate");
  const targetNumbers = new Set(targetSlots.map((slot) => slot.dayNumber));

  // Places on days we are not touching must not be repeated.
  const usedNames: string[] = trip.days.filter((day) => !targetNumbers.has(day.dayNumber)).flatMap((day) => day.activities.map((activity) => activity.name));
  const usedIds = new Set<string>();
  const allCandidates = context.destinations.flatMap((destination) => destination.candidates);
  for (const name of usedNames) {
    const match = allCandidates.find((candidate) => candidate.place.name.toLowerCase() === name.toLowerCase());
    if (match) usedIds.add(match.id);
  }

  let source: AiProviderName = "rules";
  let aiFailed = activeAiProvider() === "rules";
  let overview: string | null = null;
  let summary: string | null = null;
  const budget: ResolveBudget = { lookupsLeft: MAX_VERIFY_LOOKUPS };

  for (const group of chunk(targetSlots, CHUNK_DAYS)) {
    let planned = new Map<number, PlannedDay>();
    if (!aiFailed) {
      try {
        const result = await planDaysWithAi(context, group, usedIds, usedNames);
        source = result.provider;
        overview ??= result.overview;
        summary ??= result.summary;
        planned = new Map(result.days.map((day) => [day.dayNumber, day]));
      } catch (error) {
        aiFailed = true;
        if (error instanceof AiUnavailableError || error instanceof Error) {
          warnings.push(`${describeAiFailure(error)}, so the remaining days were arranged from map data without AI.`);
        }
      }
    }
    for (const slot of group) {
      const day = planned.get(slot.dayNumber) ?? planDayWithRules(context, slot, usedIds);
      const rows = await materializeDay(context, slot, day, budget);
      await saveDay(trip, slot, day, rows);
      for (const row of rows) {
        usedNames.push(row.name);
        const match = allCandidates.find((candidate) => candidate.place.name.toLowerCase() === row.name.toLowerCase());
        if (match) usedIds.add(match.id);
      }
    }
  }

  // Days that no longer exist (trip was shortened) are removed on a full rebuild.
  if (isFull) await prisma.itineraryDay.deleteMany({ where: { tripId, dayNumber: { gt: trip.totalDays } } });

  if (isFull || !trip.generatedAt) {
    if (!overview) {
      const wiki = await wikiSummary(trip.destinationList[0].name);
      overview = wiki?.extract ?? trip.overview;
    }
    await prisma.trip.update({
      where: { id: tripId },
      data: {
        status: "PLANNED",
        overview: overview ?? trip.overview,
        summary: summary ?? (source === "rules" ? "This plan was arranged from OpenStreetMap and Wikipedia places without AI. Costs are not estimated." : trip.summary),
        generationSource: source,
        generatedAt: new Date(),
      },
    });
  }

  if (source === "rules" && activeAiProvider() === "rules") {
    warnings.push("No AI key is configured, so this itinerary was arranged from map data. Add a free GEMINI_API_KEY to get AI-written plans and cost estimates.");
  }
  return { source, warnings: [...new Set(warnings)] };
}

/** Swaps one activity for a different real place, keeping its position and time window. */
export async function regenerateActivity(userId: string, activityId: string): Promise<GenerationResult & { tripId: string }> {
  const activity = await prisma.activity.findFirst({
    where: { id: activityId, day: { trip: { userId, deletedAt: null } } },
    include: { day: true },
  });
  if (!activity) throw notFound("Activity");
  const tripId = activity.day.tripId;
  const trip = toTripDTO(await getOwnedTrip(userId, tripId));
  const slotIndex = Math.max(0, trip.destinationList.findIndex((destination) => destination.id === activity.day.destinationId));
  const context = await buildPlanningContext(trip, [slotIndex]);
  const slot: DaySlot = { dayNumber: activity.day.dayNumber, date: trip.days.find((day) => day.id === activity.dayId)?.date ?? trip.startDate, destinationIndex: slotIndex };
  const usedNames = trip.days.flatMap((day) => day.activities.map((entry) => entry.name));
  const isFood = ["restaurant", "cafe", "street_food"].includes(activity.category);
  const group = isFood ? "restaurant" : activity.category === "hidden_gem" ? "gem" : "attraction";

  const warnings: string[] = [];
  let source: AiProviderName = "rules";
  let replacement: PlannedActivity | null = null;
  if (activeAiProvider() !== "rules") {
    try {
      const result = await replaceActivityWithAi(context, slot, activity, usedNames);
      replacement = result.activity;
      source = result.provider;
    } catch (error) {
      warnings.push(`${describeAiFailure(error)}, so the next best mapped place was used instead.`);
    }
  }
  replacement ??= replacementWithRules(context, slotIndex, group, new Set(usedNames.map((name) => name.toLowerCase())), activity.startTime);
  if (!replacement) throw new ApiError(409, "No other suitable places were found nearby to swap in.", "no_alternative");

  const place = await resolvePlace(context, slot, replacement, { lookupsLeft: 1 });
  await prisma.activity.update({
    where: { id: activityId },
    data: {
      placeId: place ? await upsertPlace(place) : null,
      name: place?.name ?? replacement.name,
      description: replacement.description ?? place?.description ?? null,
      category: replacement.category,
      latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null,
      address: place?.address ?? null,
      // Keep the user's time window; only fill in what was empty.
      startTime: activity.startTime ?? replacement.startTime,
      endTime: activity.endTime ?? replacement.endTime,
      durationMinutes: activity.durationMinutes ?? replacement.durationMinutes,
      estimatedCost: replacement.estimatedCost,
      currency: replacement.estimatedCost != null ? trip.currency : null,
      recommendedVisitTime: replacement.recommendedVisitTime,
      reasonToVisit: replacement.reasonToVisit,
      rainAlternative: replacement.rainAlternative,
      sourceStatus: place ? "VERIFIED" : "UNVERIFIED",
      isUserModified: false,
    },
  });
  await recomputeDayLegs(activity.dayId, legMode(trip));
  return { tripId, source, warnings };
}

/** Recomputes routed legs for a day after its stops changed. */
export async function recomputeDayLegs(dayId: string, mode: Exclude<TravelMode, "transit">): Promise<void> {
  const activities = await prisma.activity.findMany({ where: { dayId }, orderBy: { order: "asc" } });
  const rows = activities.map((activity) => ({ ...activity }));
  await attachLegs(rows, mode);
  await prisma.$transaction(
    rows.map((row) =>
      prisma.activity.update({
        where: { id: row.id },
        data: { travelMode: row.travelMode, travelMeters: row.travelMeters, travelSeconds: row.travelSeconds, travelSource: row.travelSource },
      }),
    ),
  );
}
