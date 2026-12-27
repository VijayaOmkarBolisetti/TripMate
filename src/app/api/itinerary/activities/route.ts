import { NextResponse } from "next/server";
import { notFound, parseBody, requireUserId, route } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { activityInputSchema } from "@/lib/validation/trip";
import { addActivity } from "@/services/itinerary/edit";
import { getOwnedTrip, toTripDTO } from "@/services/trips";

export const POST = route(async (request) => {
  const userId = await requireUserId();
  const input = await parseBody(request, activityInputSchema);
  const activityId = await addActivity(userId, input);
  const day = await prisma.itineraryDay.findUnique({ where: { id: input.dayId }, select: { tripId: true } });
  if (!day) throw notFound("Day");
  return NextResponse.json({ activityId, trip: toTripDTO(await getOwnedTrip(userId, day.tripId)) }, { status: 201 });
});
