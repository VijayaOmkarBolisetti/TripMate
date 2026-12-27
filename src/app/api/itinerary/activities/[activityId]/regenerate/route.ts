import { enforceRateLimit, requireUserId, route, uuidParam } from "@/lib/api";
import { regenerateActivity } from "@/services/itinerary/generate";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

export const maxDuration = 120;

export const POST = route(async (request, { params }: { params: Promise<{ activityId: string }> }) => {
  const userId = await requireUserId();
  const activityId = uuidParam.parse((await params).activityId);
  enforceRateLimit(request, "generate-activity", 15, 60_000, userId);
  const { tripId, ...result } = await regenerateActivity(userId, activityId);
  return { ...result, trip: toTripDTO(await getOwnedTrip(userId, tripId)) };
});
