import { z } from "zod";
import { ApiError, enforceRateLimit, parseBody, route } from "@/lib/api";
import { computeRoute, RouteUnavailableError } from "@/services/routes";

const bodySchema = z.object({
  points: z.array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })).min(2).max(25),
  mode: z.enum(["driving", "walking", "cycling", "transit"]).default("driving"),
});

export const POST = route(async (request) => {
  enforceRateLimit(request, "routes", 60);
  const { points, mode } = await parseBody(request, bodySchema);
  try {
    return await computeRoute(points, mode, true);
  } catch (error) {
    if (error instanceof RouteUnavailableError) throw new ApiError(422, error.message, "route_unavailable");
    throw error;
  }
});
