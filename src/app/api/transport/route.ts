import { z } from "zod";
import { enforceRateLimit, parseBody, route } from "@/lib/api";
import { ISO_DATE } from "@/lib/dates";
import { getTransportOptions } from "@/services/transportation";

const point = z.object({ name: z.string().trim().min(1).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), countryCode: z.string().length(2).nullish() });
const bodySchema = z.object({ from: point, to: point, date: z.string().regex(ISO_DATE).optional() });

export const POST = route(async (request) => {
  enforceRateLimit(request, "transport", 20);
  return getTransportOptions(await parseBody(request, bodySchema));
});
