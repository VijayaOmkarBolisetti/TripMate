import { z } from "zod";
import { enforceRateLimit, route } from "@/lib/api";
import { getSharedTrip } from "@/services/trips";

/** Public, read-only trip view for anyone holding an active share link. */
export const GET = route(async (request, { params }: { params: Promise<{ token: string }> }) => {
  enforceRateLimit(request, "share", 60);
  const token = z.string().min(10).max(80).parse((await params).token);
  return { trip: await getSharedTrip(token) };
});
