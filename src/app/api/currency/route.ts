import { z } from "zod";
import { ApiError, enforceRateLimit, parseQuery, route } from "@/lib/api";
import { ISO_DATE, toISODate } from "@/lib/dates";
import { UpstreamError } from "@/lib/http";
import { getRate } from "@/services/currency";

const code = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code");
const querySchema = z.object({ base: code, quote: code, date: z.string().regex(ISO_DATE).optional() });

export const GET = route(async (request) => {
  enforceRateLimit(request, "currency", 60);
  const { base, quote, date } = parseQuery(request, querySchema);
  if (date && date > toISODate(new Date())) throw new ApiError(400, "Historical rates are only available for past dates", "future_date");
  try {
    return await getRate(base, quote, date);
  } catch (error) {
    if (error instanceof UpstreamError && (error.status === 404 || error.status === 400)) {
      throw new ApiError(404, date ? `No historical rate is published for ${base}/${quote}. Historical data covers major currencies only.` : `No exchange rate is available for ${base}/${quote}.`, "rate_unavailable");
    }
    throw error;
  }
});
