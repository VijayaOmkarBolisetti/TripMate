import { notFound, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const DELETE = route(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  const result = await prisma.savedPlace.deleteMany({ where: { id, userId } });
  if (!result.count) throw notFound("Saved place");
  return { ok: true };
});
