import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { attractionCandidates, nearbyPlaces } from "@/services/places";

const querySchema = z.object({
  lat: latSchema,
  lng: lngSchema,
  group: z.enum(["attractions", "restaurants", "hotels", "gems"]).default("attractions"),
  radius: z.coerce.number().min(500).max(50_000).default(8000),
});

export const GET = route(async (request) => {
  enforceRateLimit(request, "nearby", 40);
  const { lat, lng, group, radius } = parseQuery(request, querySchema);
  const places = group === "attractions" ? await attractionCandidates(lat, lng, radius) : await nearbyPlaces(group, lat, lng, radius);
  return { places: places.slice(0, 80) };
});
