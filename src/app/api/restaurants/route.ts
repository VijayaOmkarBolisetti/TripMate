import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { nearbyPlaces, rankPlaces } from "@/services/places";

const querySchema = z.object({ lat: latSchema, lng: lngSchema, radius: z.coerce.number().min(500).max(20_000).default(4000) });

export const GET = route(async (request) => {
  enforceRateLimit(request, "restaurants", 30);
  const { lat, lng, radius } = parseQuery(request, querySchema);
  const places = await nearbyPlaces("restaurants", lat, lng, radius, 200);
  return { restaurants: rankPlaces(places).slice(0, 120), source: places[0]?.provider === "google" ? "Google Places" : "OpenStreetMap" };
});
