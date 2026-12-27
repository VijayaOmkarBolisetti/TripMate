import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { getWeather } from "@/services/weather";

const querySchema = z.object({ lat: latSchema, lng: lngSchema });

export const GET = route(async (request) => {
  enforceRateLimit(request, "weather", 60);
  const { lat, lng } = parseQuery(request, querySchema);
  return getWeather(lat, lng);
});
