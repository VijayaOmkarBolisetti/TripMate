import { notFound, parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { activityUpdateSchema } from "@/lib/validation/trip";
import { removeActivity, updateActivity } from "@/services/itinerary/edit";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

type Context = { params: Promise<{ activityId: string }> };

async function tripIdOf(userId: string, activityId: string): Promise<string> {
  const activity = await prisma.activity.findFirst({ where: { id: activityId, day: { trip: { userId, deletedAt: null } } }, select: { day: { select: { tripId: true } } } });
  if (!activity) throw notFound("Activity");
  return activity.day.tripId;
}

export const PATCH = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const activityId = uuidParam.parse((await params).activityId);
  const tripId = await tripIdOf(userId, activityId);
  await updateActivity(userId, activityId, await parseBody(request, activityUpdateSchema));
  return { trip: toTripDTO(await getOwnedTrip(userId, tripId)) };
});

export const DELETE = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const activityId = uuidParam.parse((await params).activityId);
  const tripId = await tripIdOf(userId, activityId);
  await removeActivity(userId, activityId);
  return { trip: toTripDTO(await getOwnedTrip(userId, tripId)) };
});
