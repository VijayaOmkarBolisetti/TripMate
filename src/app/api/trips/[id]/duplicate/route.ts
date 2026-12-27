import { requireUserId, route, uuidParam } from "@/lib/api";
import { duplicateTrip, toSummaryDTO } from "@/services/trips";

export const POST = route(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  return { trip: toSummaryDTO(await duplicateTrip(userId, id)) };
});
