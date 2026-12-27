import { parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { reorderSchema } from "@/lib/validation/trip";
import { reorderActivities } from "@/services/itinerary/edit";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  await reorderActivities(userId, id, await parseBody(request, reorderSchema));
  return { trip: toTripDTO(await getOwnedTrip(userId, id)) };
});
