import { NextResponse } from "next/server";
import { enforceRateLimit, parseBody, requireUserId, route } from "@/lib/api";
import { tripInputSchema } from "@/lib/validation/trip";
import { createTrip, listTrips, toTripDTO } from "@/services/trips";

export const GET = route(async () => {
  const userId = await requireUserId();
  return { trips: await listTrips(userId) };
});

export const POST = route(async (request) => {
  const userId = await requireUserId();
  enforceRateLimit(request, "trip-create", 20, 60_000, userId);
  const input = await parseBody(request, tripInputSchema);
  const trip = await createTrip(userId, input);
  return NextResponse.json({ trip: toTripDTO(trip) }, { status: 201 });
});
