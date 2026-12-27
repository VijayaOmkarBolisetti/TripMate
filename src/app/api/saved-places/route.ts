import { parseBody, requireUserId, route } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { savedPlaceInputSchema } from "@/lib/validation/trip";
import type { SavedPlaceDTO } from "@/types";

async function list(userId: string): Promise<SavedPlaceDTO[]> {
  const places = await prisma.savedPlace.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  return places.map((place) => ({
    id: place.id,
    kind: place.kind,
    name: place.name,
    displayName: place.displayName,
    country: place.country,
    latitude: place.latitude,
    longitude: place.longitude,
    imageUrl: place.imageUrl,
    refKey: place.refKey,
    note: place.note,
    createdAt: place.createdAt.toISOString(),
  }));
}

export const GET = route(async () => {
  const userId = await requireUserId();
  return { places: await list(userId) };
});

export const POST = route(async (request) => {
  const userId = await requireUserId();
  const input = await parseBody(request, savedPlaceInputSchema);
  const data = { kind: input.kind, name: input.name, displayName: input.displayName ?? null, country: input.country ?? null, latitude: input.latitude, longitude: input.longitude, imageUrl: input.imageUrl ?? null, note: input.note ?? null };
  await prisma.savedPlace.upsert({ where: { userId_refKey: { userId, refKey: input.refKey } }, update: data, create: { userId, refKey: input.refKey, ...data } });
  return { places: await list(userId) };
});
