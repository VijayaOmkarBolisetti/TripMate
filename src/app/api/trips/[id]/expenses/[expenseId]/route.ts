import { parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { expenseInputSchema } from "@/lib/validation/trip";
import { deleteExpense, getBudgetSummary, updateExpense } from "@/services/budget";

type Context = { params: Promise<{ id: string; expenseId: string }> };

export const PUT = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const { id, expenseId } = await params;
  await updateExpense(userId, uuidParam.parse(id), uuidParam.parse(expenseId), await parseBody(request, expenseInputSchema));
  return getBudgetSummary(userId, id);
});

export const DELETE = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const { id, expenseId } = await params;
  await deleteExpense(userId, uuidParam.parse(id), uuidParam.parse(expenseId));
  return getBudgetSummary(userId, id);
});
