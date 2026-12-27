import { notFound, parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { checklistItemUpdateSchema } from "@/lib/validation/trip";

type Context = { params: Promise<{ itemId: string }> };

async function ownedItem(userId: string, itemId: string) {
  const item = await prisma.checklistItem.findFirst({ where: { id: itemId, checklist: { trip: { userId, deletedAt: null } } }, select: { id: true } });
  if (!item) throw notFound("Checklist item");
  return item;
}

export const PATCH = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const itemId = uuidParam.parse((await params).itemId);
  const input = await parseBody(request, checklistItemUpdateSchema);
  await ownedItem(userId, itemId);
  const item = await prisma.checklistItem.update({ where: { id: itemId }, data: input });
  return { id: item.id, checked: item.checked, label: item.label };
});

export const DELETE = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const itemId = uuidParam.parse((await params).itemId);
  await ownedItem(userId, itemId);
  await prisma.checklistItem.delete({ where: { id: itemId } });
  return { ok: true };
});
