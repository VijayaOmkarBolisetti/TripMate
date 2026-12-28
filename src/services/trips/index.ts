import "server-only";
import { randomBytes } from "node:crypto";
import { classifyTravellers } from "@/constants/trip";
import { currencyForCountry } from "@/constants/currencies";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError, notFound } from "@/lib/api";
import { daysInclusive, parseISODate, todayInTimezone, toISODate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { TripInput, TripUpdate } from "@/lib/validation/trip";
import { wikiImage } from "@/services/places/wikipedia";
import { timezoneFor } from "@/services/weather";
import type { ActivityDTO, DayDTO, TripDTO, TripPhase, TripSummaryDTO } from "@/types";

export const tripInclude = {
  travellers: true,
  destinations: { orderBy: { order: "asc" } },
  preference: true,
  days: { orderBy: { dayNumber: "asc" }, include: { activities: { orderBy: { order: "asc" }, include: { place: true } } } },
  shares: { where: { revokedAt: null }, orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.TripInclude;

const summaryInclude = { travellers: true, destinations: { orderBy: { order: "asc" } } } satisfies Prisma.TripInclude;

export type TripRecord = Prisma.TripGetPayload<{ include: typeof tripInclude }>;
type SummaryRecord = Prisma.TripGetPayload<{ include: typeof summaryInclude }>;
type ActivityRecord = TripRecord["days"][number]["activities"][number];

const num = (value: { toString(): string } | null | undefined): number | null => (value == null ? null : Number(value));

export function toActivityDTO(activity: ActivityRecord): ActivityDTO {
  return {
    id: activity.id,
    dayId: activity.dayId,
    order: activity.order,
    timeSlot: activity.timeSlot,
    name: activity.name,
    description: activity.description,
    category: activity.category,
    latitude: activity.latitude,
    longitude: activity.longitude,
    address: activity.address,
    startTime: activity.startTime,
    endTime: activity.endTime,
    durationMinutes: activity.durationMinutes,
    estimatedCost: num(activity.estimatedCost),
    currency: activity.currency,
    recommendedVisitTime: activity.recommendedVisitTime,
    reasonToVisit: activity.reasonToVisit,
    // Trips planned before the fix may hold a bare internal id ("A25") here; never show that.
    rainAlternative: activity.rainAlternative && !/^[A-Z]\d{1,3}$/.test(activity.rainAlternative.trim()) ? activity.rainAlternative : null,
    sourceStatus: activity.sourceStatus,
    isUserModified: activity.isUserModified,
    travelMode: activity.travelMode,
    travelMeters: activity.travelMeters,
    travelSeconds: activity.travelSeconds,
    travelSource: activity.travelSource,
    imageUrl: activity.place?.imageUrl ?? null,
    wikipediaUrl: activity.place?.wikipediaUrl ?? null,
    website: activity.place?.website ?? null,
    openingHours: activity.place?.openingHours ?? null,
  };
}

function phaseOf(status: string, startDate: string, endDate: string, timezone?: string | null): TripPhase {
  if (status === "DRAFT") return "draft";
  const today = todayInTimezone(timezone);
  if (today < startDate) return "upcoming";
  if (today > endDate) return "completed";
  return "ongoing";
}

function counts(travellers: { type: string; count: number }[]) {
  const of = (type: string) => travellers.find((traveller) => traveller.type === type)?.count ?? 0;
  return { adults: of("ADULT"), children: of("CHILD"), infants: of("INFANT") };
}

export function toSummaryDTO(trip: SummaryRecord): TripSummaryDTO {
  const startDate = toISODate(trip.startDate);
  const endDate = toISODate(trip.endDate);
  const people = counts(trip.travellers);
  return {
    id: trip.id,
    title: trip.title,
    status: trip.status,
    phase: phaseOf(trip.status, startDate, endDate, trip.destinations[0]?.timezone),
    startDate,
    endDate,
    totalDays: trip.totalDays,
    budgetTotal: Number(trip.budgetTotal),
    currency: trip.currency,
    travellerType: trip.travellerType,
    travellerCount: people.adults + people.children + people.infants,
    coverImageUrl: trip.coverImageUrl,
    destinations: trip.destinations.map((destination) => ({ name: destination.name, country: destination.country })),
    generationSource: trip.generationSource,
    updatedAt: trip.updatedAt.toISOString(),
  };
}

export function toTripDTO(trip: TripRecord, readOnly = false): TripDTO {
  const share = trip.shares[0];
  const days: DayDTO[] = trip.days.map((day) => ({
    id: day.id,
    dayNumber: day.dayNumber,
    date: toISODate(day.date),
    title: day.title,
    summary: day.summary,
    estimatedCost: num(day.estimatedCost),
    weatherNote: day.weatherNote,
    userModified: day.userModified,
    destinationId: day.destinationId,
    activities: day.activities.map(toActivityDTO),
  }));
  return {
    ...toSummaryDTO(trip),
    startLocationName: trip.startLocationName,
    startLatitude: trip.startLatitude,
    startLongitude: trip.startLongitude,
    flexibleDates: trip.flexibleDates,
    budgetTier: trip.budgetTier,
    pace: trip.pace,
    overview: trip.overview,
    summary: trip.summary,
    generatedAt: trip.generatedAt?.toISOString() ?? null,
    travellers: counts(trip.travellers),
    destinationList: trip.destinations.map((destination) => ({
      id: destination.id,
      order: destination.order,
      name: destination.name,
      displayName: destination.displayName,
      country: destination.country,
      countryCode: destination.countryCode,
      latitude: destination.latitude,
      longitude: destination.longitude,
      timezone: destination.timezone,
      currency: destination.currency,
    })),
    preference: trip.preference
      ? {
          interests: trip.preference.interests,
          transportModes: trip.preference.transportModes,
          accommodationTypes: trip.preference.accommodationTypes,
          dietary: trip.preference.dietary,
          allergies: trip.preference.allergies,
          notes: trip.preference.notes,
        }
      : null,
    days,
    // The share token is only ever returned to the owner.
    share: share && !readOnly ? { token: share.token, createdAt: share.createdAt.toISOString() } : null,
    readOnly,
  };
}

/** Loads a trip the user owns, or throws 404 (never reveals other users' trips). */
export async function getOwnedTrip(userId: string, tripId: string): Promise<TripRecord> {
  const trip = await prisma.trip.findFirst({ where: { id: tripId, userId, deletedAt: null }, include: tripInclude });
  if (!trip) throw notFound("Trip");
  return trip;
}

/** Cheap ownership check for nested resources. */
export async function assertTripOwner(userId: string, tripId: string) {
  const trip = await prisma.trip.findFirst({ where: { id: tripId, userId, deletedAt: null }, select: { id: true, currency: true, budgetTotal: true, startDate: true, endDate: true } });
  if (!trip) throw notFound("Trip");
  return trip;
}

export async function listTrips(userId: string): Promise<TripSummaryDTO[]> {
  const trips = await prisma.trip.findMany({ where: { userId, deletedAt: null }, include: summaryInclude, orderBy: { startDate: "asc" } });
  return trips.map(toSummaryDTO);
}

async function destinationRows(destinations: TripInput["destinations"]) {
  return Promise.all(
    destinations.map(async (destination, order) => ({
      order,
      name: destination.name,
      displayName: destination.displayName,
      country: destination.country ?? null,
      countryCode: destination.countryCode?.toUpperCase() ?? null,
      latitude: destination.latitude,
      longitude: destination.longitude,
      timezone: await timezoneFor(destination.latitude, destination.longitude),
      currency: currencyForCountry(destination.countryCode) ?? null,
      provider: destination.provider ?? null,
      providerRef: destination.providerRef ?? null,
    })),
  );
}

function travellerRows(adults: number, children: number, infants: number) {
  return [
    { type: "ADULT" as const, count: adults },
    { type: "CHILD" as const, count: children },
    { type: "INFANT" as const, count: infants },
  ];
}

function defaultTitle(input: Pick<TripInput, "destinations" | "startDate" | "endDate">): string {
  const days = daysInclusive(input.startDate, input.endDate);
  const names = input.destinations.map((destination) => destination.name);
  const where = names.length > 2 ? `${names[0]}, ${names[1]} +${names.length - 2}` : names.join(" & ");
  return `${days} ${days === 1 ? "day" : "days"} in ${where}`;
}

export async function createTrip(userId: string, input: TripInput): Promise<TripRecord> {
  const [destinations, coverImageUrl] = await Promise.all([destinationRows(input.destinations), wikiImage(input.destinations[0].name)]);
  return prisma.trip.create({
    data: {
      userId,
      title: input.title?.trim() || defaultTitle(input),
      status: "DRAFT",
      startLocationName: input.startLocation?.name ?? null,
      startLatitude: input.startLocation?.latitude ?? null,
      startLongitude: input.startLocation?.longitude ?? null,
      startDate: parseISODate(input.startDate),
      endDate: parseISODate(input.endDate),
      flexibleDates: input.flexibleDates,
      totalDays: daysInclusive(input.startDate, input.endDate),
      budgetTotal: input.budgetTotal,
      currency: input.currency,
      budgetTier: input.budgetTier,
      pace: input.pace,
      travellerType: classifyTravellers(input.adults, input.children, input.infants),
      coverImageUrl,
      travellers: { create: travellerRows(input.adults, input.children, input.infants) },
      destinations: { create: destinations },
      preference: {
        create: {
          interests: input.interests,
          transportModes: input.transportModes,
          accommodationTypes: input.accommodationTypes,
          dietary: input.dietary,
          allergies: input.allergies ?? null,
          notes: input.notes ?? null,
        },
      },
    },
    include: tripInclude,
  });
}

export async function updateTrip(userId: string, tripId: string, input: TripUpdate): Promise<TripRecord> {
  const existing = await getOwnedTrip(userId, tripId);
  const startDate = input.startDate ?? toISODate(existing.startDate);
  const endDate = input.endDate ?? toISODate(existing.endDate);
  if (endDate < startDate) throw new ApiError(400, "End date cannot be before the start date", "validation");

  const people = counts(existing.travellers);
  const adults = input.adults ?? people.adults;
  const children = input.children ?? people.children;
  const infants = input.infants ?? people.infants;
  const newDestinations = input.destinations ? await destinationRows(input.destinations) : null;
  const coverImageUrl = input.destinations ? await wikiImage(input.destinations[0].name) : undefined;
  const preferenceTouched = ["interests", "transportModes", "accommodationTypes", "dietary", "allergies", "notes"].some((key) => key in input);

  await prisma.$transaction(async (tx) => {
    if (newDestinations) {
      await tx.destination.deleteMany({ where: { tripId } });
      await tx.destination.createMany({ data: newDestinations.map((row) => ({ ...row, tripId })) });
    }
    if (input.adults != null || input.children != null || input.infants != null) {
      for (const row of travellerRows(adults, children, infants)) {
        await tx.traveller.upsert({ where: { tripId_type: { tripId, type: row.type } }, update: { count: row.count }, create: { tripId, ...row } });
      }
    }
    if (preferenceTouched) {
      const data = {
        interests: input.interests,
        transportModes: input.transportModes,
        accommodationTypes: input.accommodationTypes,
        dietary: input.dietary,
        allergies: input.allergies,
        notes: input.notes,
      };
      await tx.tripPreference.upsert({
        where: { tripId },
        update: data,
        create: { tripId, interests: data.interests ?? [], transportModes: data.transportModes ?? [], accommodationTypes: data.accommodationTypes ?? [], dietary: data.dietary ?? [], allergies: data.allergies ?? null, notes: data.notes ?? null },
      });
    }
    await tx.trip.update({
      where: { id: tripId },
      data: {
        title: input.title,
        status: input.status,
        startLocationName: input.startLocation === undefined ? undefined : (input.startLocation?.name ?? null),
        startLatitude: input.startLocation === undefined ? undefined : (input.startLocation?.latitude ?? null),
        startLongitude: input.startLocation === undefined ? undefined : (input.startLocation?.longitude ?? null),
        startDate: parseISODate(startDate),
        endDate: parseISODate(endDate),
        totalDays: daysInclusive(startDate, endDate),
        flexibleDates: input.flexibleDates,
        budgetTotal: input.budgetTotal,
        currency: input.currency,
        budgetTier: input.budgetTier,
        pace: input.pace,
        travellerType: classifyTravellers(adults, children, infants),
        coverImageUrl,
      },
    });
  });
  return getOwnedTrip(userId, tripId);
}

export async function softDeleteTrip(userId: string, tripId: string) {
  await assertTripOwner(userId, tripId);
  await prisma.$transaction([
    prisma.trip.update({ where: { id: tripId }, data: { deletedAt: new Date() } }),
    prisma.sharedTrip.updateMany({ where: { tripId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
}

export async function duplicateTrip(userId: string, tripId: string): Promise<TripRecord> {
  const source = await getOwnedTrip(userId, tripId);
  const destinationIdMap = new Map<string, number>(source.destinations.map((destination) => [destination.id, destination.order]));

  const copy = await prisma.trip.create({
    data: {
      userId,
      title: `${source.title} (copy)`,
      status: source.status,
      startLocationName: source.startLocationName,
      startLatitude: source.startLatitude,
      startLongitude: source.startLongitude,
      startDate: source.startDate,
      endDate: source.endDate,
      flexibleDates: source.flexibleDates,
      totalDays: source.totalDays,
      budgetTotal: source.budgetTotal,
      currency: source.currency,
      budgetTier: source.budgetTier,
      travellerType: source.travellerType,
      pace: source.pace,
      overview: source.overview,
      summary: source.summary,
      coverImageUrl: source.coverImageUrl,
      generationSource: source.generationSource,
      generatedAt: source.generatedAt,
      travellers: { create: source.travellers.map(({ type, count }) => ({ type, count })) },
      destinations: {
        create: source.destinations.map(({ order, name, displayName, country, countryCode, latitude, longitude, timezone, currency, provider, providerRef }) => ({
          order, name, displayName, country, countryCode, latitude, longitude, timezone, currency, provider, providerRef,
        })),
      },
      preference: source.preference
        ? {
            create: {
              interests: source.preference.interests,
              transportModes: source.preference.transportModes,
              accommodationTypes: source.preference.accommodationTypes,
              dietary: source.preference.dietary,
              allergies: source.preference.allergies,
              notes: source.preference.notes,
            },
          }
        : undefined,
    },
    include: { destinations: true },
  });

  const newDestinationByOrder = new Map(copy.destinations.map((destination) => [destination.order, destination.id]));
  for (const day of source.days) {
    const order = day.destinationId ? destinationIdMap.get(day.destinationId) : undefined;
    await prisma.itineraryDay.create({
      data: {
        tripId: copy.id,
        destinationId: order != null ? (newDestinationByOrder.get(order) ?? null) : null,
        dayNumber: day.dayNumber,
        date: day.date,
        title: day.title,
        summary: day.summary,
        estimatedCost: day.estimatedCost,
        weatherNote: day.weatherNote,
        userModified: day.userModified,
        activities: {
          create: day.activities.map(({ id: _id, dayId: _dayId, place: _place, createdAt: _c, updatedAt: _u, ...activity }) => activity),
        },
      },
    });
  }
  return getOwnedTrip(userId, copy.id);
}

export async function createShare(userId: string, tripId: string) {
  await assertTripOwner(userId, tripId);
  const existing = await prisma.sharedTrip.findFirst({ where: { tripId, revokedAt: null }, orderBy: { createdAt: "desc" } });
  if (existing) return existing;
  return prisma.sharedTrip.create({ data: { tripId, token: randomBytes(18).toString("base64url") } });
}

export async function revokeShare(userId: string, tripId: string) {
  await assertTripOwner(userId, tripId);
  await prisma.sharedTrip.updateMany({ where: { tripId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Read-only view of a trip through an active share link. */
export async function getSharedTrip(token: string): Promise<TripDTO> {
  const share = await prisma.sharedTrip.findUnique({ where: { token }, include: { trip: { include: tripInclude } } });
  const expired = share?.expiresAt ? share.expiresAt < new Date() : false;
  if (!share || share.revokedAt || expired || share.trip.deletedAt) throw notFound("Shared trip");
  // A share link shows the itinerary only: money, preferences and the owner's start location stay private.
  const dto = toTripDTO(share.trip, true);
  return { ...dto, budgetTotal: 0, preference: null, startLocationName: null, startLatitude: null, startLongitude: null, share: null };
}
