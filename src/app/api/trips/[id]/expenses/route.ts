import { parseBody, requireUserId, route, uuidParam } from "@/lib/api";
import { expenseInputSchema } from "@/lib/validation/trip";
import { addExpense, getBudgetSummary } from "@/services/budget";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  return getBudgetSummary(userId, id);
});

export const POST = route(async (request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  await addExpense(userId, id, await parseBody(request, expenseInputSchema));
  return getBudgetSummary(userId, id);
});
