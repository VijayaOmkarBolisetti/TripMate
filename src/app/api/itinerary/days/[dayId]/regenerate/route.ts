import { enforceRateLimit, notFound, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { generateItinerary } from "@/services/itinerary/generate";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

export const maxDuration = 300;

/** Rebuilds exactly one day. No other day is read for writing, so edits elsewhere are never touched. */
export const POST = route(async (request, { params }: { params: Promise<{ dayId: string }> }) => {
  const userId = await requireUserId();
  const dayId = uuidParam.parse((await params).dayId);
  enforceRateLimit(request, "generate", 6, 60_000, userId);
  const day = await prisma.itineraryDay.findFirst({ where: { id: dayId, trip: { userId, deletedAt: null } }, select: { tripId: true, dayNumber: true } });
  if (!day) throw notFound("Day");
  const result = await generateItinerary(userId, day.tripId, { dayNumbers: [day.dayNumber] });
  return { ...result, trip: toTripDTO(await getOwnedTrip(userId, day.tripId)) };
});
