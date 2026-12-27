import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { nearbyPlaces } from "@/services/places";

const querySchema = z.object({ lat: latSchema, lng: lngSchema, radius: z.coerce.number().min(2000).max(60_000).default(30_000) });

/**
 * Hidden-gems explorer data. "lesser_known" is a heuristic (no Wikipedia/Wikidata entry), and each
 * place carries the basis for its label so the UI never overstates it.
 */
export const GET = route(async (request) => {
  enforceRateLimit(request, "gems", 30);
  const { lat, lng, radius } = parseQuery(request, querySchema);
  const places = await nearbyPlaces("gems", lat, lng, radius, 200);
  const lesserKnown = places.filter((place) => place.popularity === "lesser_known");
  const popular = places.filter((place) => place.popularity === "popular");
  return { lesserKnown: lesserKnown.slice(0, 90), popular: popular.slice(0, 40), radiusMeters: radius, source: places[0]?.provider === "google" ? "Google Places" : "OpenStreetMap + Wikipedia" };
});
