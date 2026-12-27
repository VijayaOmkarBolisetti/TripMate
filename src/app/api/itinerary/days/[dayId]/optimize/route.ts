import { ApiError, notFound, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { optimizeDay } from "@/services/itinerary/edit";
import { RouteUnavailableError } from "@/services/routes";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

export const POST = route(async (_request, { params }: { params: Promise<{ dayId: string }> }) => {
  const userId = await requireUserId();
  const dayId = uuidParam.parse((await params).dayId);
  const day = await prisma.itineraryDay.findFirst({ where: { id: dayId, trip: { userId, deletedAt: null } }, select: { tripId: true } });
  if (!day) throw notFound("Day");
  try {
    const result = await optimizeDay(userId, dayId);
    return { ...result, trip: toTripDTO(await getOwnedTrip(userId, day.tripId)) };
  } catch (error) {
    if (error instanceof RouteUnavailableError) throw new ApiError(422, error.message, "route_unavailable");
    throw error;
  }
});
