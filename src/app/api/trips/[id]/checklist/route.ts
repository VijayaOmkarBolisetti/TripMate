import { parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { checklistItemInputSchema } from "@/lib/validation/trip";
import { getChecklist, refreshChecklist } from "@/services/checklist";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  return { items: await getChecklist(userId, id) };
});

/** Adds a custom item. */
export const POST = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  const input = await parseBody(request, checklistItemInputSchema);
  await getChecklist(userId, id); // verifies ownership and makes sure the checklist exists
  const checklist = await prisma.travelChecklist.findUniqueOrThrow({ where: { tripId: id }, select: { id: true, _count: { select: { items: true } } } });
  await prisma.checklistItem.create({ data: { checklistId: checklist.id, category: input.category, label: input.label, isCustom: true, order: checklist._count.items } });
  return { items: await getChecklist(userId, id) };
});

/** Rebuilds the suggested items from the current trip details and forecast. */
export const PUT = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  return { items: await refreshChecklist(userId, id) };
});
