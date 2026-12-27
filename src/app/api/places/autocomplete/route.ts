import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { searchDestinations } from "@/services/places";

const querySchema = z.object({ q: z.string().trim().min(2).max(120), lat: latSchema.optional(), lng: lngSchema.optional() });

export const GET = route(async (request) => {
  enforceRateLimit(request, "autocomplete", 90);
  const { q, lat, lng } = parseQuery(request, querySchema);
  const results = await searchDestinations(q, lat != null && lng != null ? { lat, lng } : undefined);
  return { results };
});
