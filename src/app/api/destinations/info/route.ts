import { z } from "zod";
import { enforceRateLimit, parseQuery, route } from "@/lib/api";
import { wikiSummary } from "@/services/places/wikipedia";

const querySchema = z.object({ name: z.string().trim().min(1).max(160) });

/** Destination overview text and photo from Wikipedia (null fields when there is no article). */
export const GET = route(async (request) => {
  enforceRateLimit(request, "destination-info", 60);
  const { name } = parseQuery(request, querySchema);
  const summary = await wikiSummary(name);
  return { name, summary };
});
