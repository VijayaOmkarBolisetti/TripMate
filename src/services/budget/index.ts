import "server-only";
import { EXPENSE_CATEGORIES } from "@/constants/trip";
import { notFound } from "@/lib/api";
import { parseISODate, toISODate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { ExpenseInput } from "@/lib/validation/trip";
import { getRate } from "@/services/currency";
import { assertTripOwner } from "@/services/trips";
import type { BudgetSummaryDTO, ExpenseCategory, ExpenseDTO } from "@/types";

const FOOD = new Set(["restaurant", "cafe", "street_food"]);
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Converts an expense into the trip's base currency, keeping the original amount, rate, source and date. */
async function convert(input: ExpenseInput, baseCurrency: string) {
  const today = toISODate(new Date());
  // Past transactions use the historical rate for that day when the provider has one.
  let quote;
  if (input.currency !== baseCurrency && input.spentOn < today) {
    try {
      quote = await getRate(input.currency, baseCurrency, input.spentOn);
    } catch {
      quote = await getRate(input.currency, baseCurrency);
    }
  } else {
    quote = await getRate(input.currency, baseCurrency);
  }
  return {
    baseAmount: round2(input.amount * quote.rate),
    baseCurrency,
    exchangeRate: quote.rate,
    rateSource: quote.stale ? `${quote.source} (stored copy)` : quote.source,
    rateDate: parseISODate(quote.rateDate),
  };
}

export async function addExpense(userId: string, tripId: string, input: ExpenseInput): Promise<string> {
  const trip = await assertTripOwner(userId, tripId);
  const conversion = await convert(input, trip.currency);
  const expense = await prisma.expense.create({
    data: { tripId, kind: input.kind, category: input.category, description: input.description, amount: input.amount, currency: input.currency, spentOn: parseISODate(input.spentOn), ...conversion },
  });
  return expense.id;
}

export async function updateExpense(userId: string, tripId: string, expenseId: string, input: ExpenseInput): Promise<void> {
  const trip = await assertTripOwner(userId, tripId);
  const existing = await prisma.expense.findFirst({ where: { id: expenseId, tripId } });
  if (!existing) throw notFound("Expense");
  const conversion = await convert(input, trip.currency);
  await prisma.expense.update({
    where: { id: expenseId },
    data: { kind: input.kind, category: input.category, description: input.description, amount: input.amount, currency: input.currency, spentOn: parseISODate(input.spentOn), ...conversion },
  });
}

export async function deleteExpense(userId: string, tripId: string, expenseId: string): Promise<void> {
  await assertTripOwner(userId, tripId);
  const result = await prisma.expense.deleteMany({ where: { id: expenseId, tripId } });
  if (!result.count) throw notFound("Expense");
}

export async function getBudgetSummary(userId: string, tripId: string): Promise<BudgetSummaryDTO> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId, deletedAt: null },
    include: { travellers: true, expenses: { orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] }, days: { include: { activities: { select: { category: true, estimatedCost: true } } } } },
  });
  if (!trip) throw notFound("Trip");

  const planned = Number(trip.budgetTotal);
  const travellerCount = Math.max(1, trip.travellers.reduce((sum, traveller) => sum + traveller.count, 0));
  const byCategory = new Map<ExpenseCategory, { planned: number; actual: number }>(EXPENSE_CATEGORIES.map((category) => [category.value, { planned: 0, actual: 0 }]));
  const byDay = new Map<string, number>();

  // Itinerary estimates count towards "estimated" spend, split into food vs activities.
  for (const day of trip.days) {
    for (const activity of day.activities) {
      if (activity.estimatedCost == null) continue;
      byCategory.get(FOOD.has(activity.category) ? "FOOD" : "ACTIVITIES")!.planned += Number(activity.estimatedCost);
    }
  }

  let actual = 0;
  const expenses: ExpenseDTO[] = trip.expenses.map((expense) => {
    const baseAmount = Number(expense.baseAmount);
    const bucket = byCategory.get(expense.category)!;
    if (expense.kind === "ACTUAL") {
      actual += baseAmount;
      bucket.actual += baseAmount;
      const date = toISODate(expense.spentOn);
      byDay.set(date, (byDay.get(date) ?? 0) + baseAmount);
    } else {
      bucket.planned += baseAmount;
    }
    return {
      id: expense.id,
      kind: expense.kind,
      category: expense.category,
      description: expense.description,
      amount: Number(expense.amount),
      currency: expense.currency,
      baseAmount,
      baseCurrency: expense.baseCurrency,
      exchangeRate: Number(expense.exchangeRate),
      rateSource: expense.rateSource,
      rateDate: expense.rateDate ? toISODate(expense.rateDate) : null,
      spentOn: toISODate(expense.spentOn),
    };
  });

  const estimated = [...byCategory.values()].reduce((sum, bucket) => sum + bucket.planned, 0);
  const committed = Math.max(actual, 0);
  const ratio = planned > 0 ? Math.max(committed, estimated) / planned : 0;
  return {
    currency: trip.currency,
    planned: round2(planned),
    estimated: round2(estimated),
    actual: round2(actual),
    remaining: round2(planned - actual),
    perPersonActual: round2(actual / travellerCount),
    perPersonPlanned: round2(planned / travellerCount),
    travellerCount,
    byCategory: [...byCategory.entries()].map(([category, bucket]) => ({ category, planned: round2(bucket.planned), actual: round2(bucket.actual) })),
    byDay: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, actual: round2(amount) })),
    warning: ratio > 1 ? "over" : ratio >= 0.85 ? "near" : "none",
    expenses,
  };
}
