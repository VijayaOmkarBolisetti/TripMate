import { enforceRateLimit, parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { generateSchema } from "@/lib/validation/trip";
import { generateItinerary } from "@/services/itinerary/generate";
import { getOwnedTrip, toTripDTO, updateTrip } from "@/services/trips";

export const maxDuration = 300;

/** Generates (or rebuilds) the whole itinerary. Days the user edited are kept unless keepEdited is false. */
export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  enforceRateLimit(request, "generate", 6, 60_000, userId);
  const { keepEdited, pace } = await parseBody(request, generateSchema);
  if (pace) await updateTrip(userId, id, { pace });
  const result = await generateItinerary(userId, id, { keepEdited });
  return { ...result, trip: toTripDTO(await getOwnedTrip(userId, id)) };
});
