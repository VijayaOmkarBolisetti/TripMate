import { parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { tripUpdateSchema } from "@/lib/validation/trip";
import { getOwnedTrip, softDeleteTrip, toTripDTO, updateTrip } from "@/services/trips";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  return { trip: toTripDTO(await getOwnedTrip(userId, id)) };
});

export const PATCH = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  const input = await parseBody(request, tripUpdateSchema);
  return { trip: toTripDTO(await updateTrip(userId, id, input)) };
});

export const DELETE = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  await softDeleteTrip(userId, id);
  return { ok: true };
});
