"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { EmptyState, ErrorState, SourceNote } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CURRENCIES, formatMoney } from "@/constants/currencies";
import { EXPENSE_CATEGORIES, labelOf } from "@/constants/trip";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, localISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { BudgetSummaryDTO, ExpenseCategory, ExpenseDTO, TripDTO } from "@/types";

const formSchema = z.object({
  kind: z.enum(["PLANNED", "ACTUAL"]),
  category: z.string().min(1),
  description: z.string().trim().min(1, "Add a short description").max(200),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount, e.g. 1200 or 49.50"),
  currency: z.string().regex(/^[A-Z]{3}$/),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
});
type FormValues = z.infer<typeof formSchema>;

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "bad" | "warn" }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "bad" && "text-destructive", tone === "warn" && "text-warning")}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function BudgetTab({ trip }: { trip: TripDTO }) {
  const queryClient = useQueryClient();
  const key = ["budget", trip.id];
  const { data, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => api<BudgetSummaryDTO>(`/api/trips/${trip.id}/expenses`) });
  const [editing, setEditing] = useState<ExpenseDTO | "new" | null>(null);

  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { kind: "ACTUAL", category: "FOOD", description: "", amount: "", currency: trip.currency, spentOn: "" } });
  const { errors } = form.formState;

  useEffect(() => {
    if (!editing) return;
    if (editing === "new") {
      const today = localISODate(new Date());
      const inTrip = today >= trip.startDate && today <= trip.endDate;
      form.reset({ kind: "ACTUAL", category: "FOOD", description: "", amount: "", currency: trip.destinationList[0]?.currency ?? trip.currency, spentOn: inTrip ? today : trip.startDate });
    } else {
      form.reset({ kind: editing.kind, category: editing.category, description: editing.description, amount: String(editing.amount), currency: editing.currency, spentOn: editing.spentOn });
    }
  }, [editing, form, trip]);

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const body = { ...values, amount: Number(values.amount) };
      return editing && editing !== "new"
        ? api<BudgetSummaryDTO>(`/api/trips/${trip.id}/expenses/${editing.id}`, { method: "PUT", body })
        : api<BudgetSummaryDTO>(`/api/trips/${trip.id}/expenses`, { method: "POST", body });
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(key, summary);
      toast.success(editing === "new" ? "Expense added" : "Expense updated");
      setEditing(null);
    },
    onError: (mutationError) => toast.error(errorMessage(mutationError)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<BudgetSummaryDTO>(`/api/trips/${trip.id}/expenses/${id}`, { method: "DELETE" }),
    onSuccess: (summary) => {
      queryClient.setQueryData(key, summary);
      toast.success("Expense removed");
    },
    onError: (mutationError) => toast.error(errorMessage(mutationError)),
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (error || !data) return <ErrorState title="The budget could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  const money = (value: number) => formatMoney(value, data.currency);
  const spentPct = data.planned > 0 ? Math.min(100, (data.actual / data.planned) * 100) : 0;
  const estimatedPct = data.planned > 0 ? Math.min(100, (data.estimated / data.planned) * 100) : 0;
  const categories = data.byCategory.filter((entry) => entry.planned > 0 || entry.actual > 0);
  const maxCategory = Math.max(1, ...categories.map((entry) => Math.max(entry.planned, entry.actual)));
  const maxDay = Math.max(1, ...data.byDay.map((entry) => entry.actual));
  const selectedCurrency = form.watch("currency");

  return (
    <div className="space-y-8">
      {data.warning !== "none" ? (
        <p role="alert" className={cn("flex items-start gap-2 rounded-xl border px-4 py-3 text-sm", data.warning === "over" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-warning/40 bg-warning/10 text-foreground")}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {data.warning === "over"
            ? data.actual > data.planned
              ? `You have spent ${money(data.actual - data.planned)} more than your budget.`
              : `Estimated costs are ${money(data.estimated - data.planned)} above your budget.`
            : "You are within 15% of your budget."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Planned budget" value={money(data.planned)} hint={`${money(data.perPersonPlanned)} per person · ${data.travellerCount} travellers`} />
        <Stat label="Estimated spend" value={money(data.estimated)} hint="Itinerary estimates + planned expenses" tone={data.estimated > data.planned ? "warn" : undefined} />
        <Stat label="Actual spend" value={money(data.actual)} hint={`${money(data.perPersonActual)} per person`} />
        <Stat label="Remaining" value={money(data.remaining)} hint="Budget minus actual spend" tone={data.remaining < 0 ? "bad" : undefined} />
      </div>

      <div className="rounded-2xl border bg-card p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">Budget used</span>
          <span className="text-muted-foreground tabular-nums">{data.planned > 0 ? `${Math.round((data.actual / data.planned) * 100)}%` : "—"}</span>
        </div>
        <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Actual spend ${Math.round(spentPct)} percent of budget, estimated ${Math.round(estimatedPct)} percent`}>
          <div className="absolute inset-y-0 left-0 rounded-full bg-primary/25" style={{ width: `${estimatedPct}%` }} />
          <div className={cn("absolute inset-y-0 left-0 rounded-full", data.actual > data.planned ? "bg-destructive" : "bg-primary")} style={{ width: `${spentPct}%` }} />
        </div>
        <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-primary" /> Actual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-primary/25" /> Estimated
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border bg-card p-5">
          <h3 className="text-lg font-semibold">By category</h3>
          {categories.length ? (
            <ul className="mt-4 space-y-3.5">
              {categories.map((entry) => (
                <li key={entry.category}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{labelOf(EXPENSE_CATEGORIES, entry.category)}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {money(entry.actual)} spent{entry.planned ? ` · ${money(entry.planned)} est.` : ""}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-primary/25" style={{ width: `${(entry.planned / maxCategory) * 100}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(entry.actual / maxCategory) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Nothing to show yet. Add an expense or generate an itinerary with cost estimates.</p>
          )}
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h3 className="text-lg font-semibold">Daily spending</h3>
          {data.byDay.length ? (
            <ul className="mt-4 space-y-2.5">
              {data.byDay.map((entry) => (
                <li key={entry.date} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
                  <span className="text-xs text-muted-foreground">{formatDate(entry.date, { day: "numeric", month: "short" })}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(entry.actual / maxDay) * 100}%` }} />
                  </span>
                  <span className="text-xs font-medium tabular-nums">{money(entry.actual)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Actual expenses will be charted here by day.</p>
          )}
        </section>
      </div>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Expenses</h3>
          <Button size="lg" className="h-10" onClick={() => setEditing("new")}>
            <Plus /> Add expense
          </Button>
        </div>
        {data.expenses.length ? (
          <ul className="mt-4 divide-y rounded-2xl border bg-card">
            {data.expenses.map((expense) => (
              <li key={expense.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {expense.description}
                    {expense.kind === "PLANNED" ? <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-normal text-secondary-foreground">Planned</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {labelOf(EXPENSE_CATEGORIES, expense.category)} · {formatDate(expense.spentOn, { day: "numeric", month: "short" })}
                    {expense.currency !== expense.baseCurrency
                      ? ` · ${formatMoney(expense.amount, expense.currency, 2)} at ${expense.exchangeRate.toFixed(4)} (${expense.rateSource ?? "rate"}${expense.rateDate ? `, ${formatDate(expense.rateDate, { day: "numeric", month: "short" })}` : ""})`
                      : ""}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatMoney(expense.baseAmount, expense.baseCurrency, 2)}</span>
                <Button variant="ghost" size="icon" aria-label={`Edit ${expense.description}`} onClick={() => setEditing(expense)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Delete ${expense.description}`} disabled={remove.isPending && remove.variables === expense.id} onClick={() => remove.mutate(expense.id)}>
                  {remove.isPending && remove.variables === expense.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState className="mt-4" icon={Receipt} title="No expenses recorded" description="Add what you spend as you go — in any currency. Amounts are converted to your trip currency with the day's rate." />
        )}
        <SourceNote className="mt-3">
          Totals are in {data.currency}. Each expense keeps its original amount, currency and the exchange rate used. Itinerary costs are rough AI estimates, not confirmed prices.
        </SourceNote>
      </section>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add an expense" : "Edit expense"}</DialogTitle>
            <DialogDescription>Record it in the currency you paid in.</DialogDescription>
          </DialogHeader>
          <form id="expense-form" className="space-y-4" noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))}>
            <div className="space-y-1.5">
              <Label htmlFor="expense-description">Description</Label>
              <Input id="expense-description" className="h-10" placeholder="e.g. Dinner at the beach shack" aria-invalid={Boolean(errors.description)} {...form.register("description")} />
              {errors.description ? <p className="text-xs text-destructive">{errors.description.message}</p> : null}
            </div>
            <div className="grid grid-cols-[1fr_8rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="expense-amount">Amount</Label>
                <Input id="expense-amount" inputMode="decimal" className="h-10" aria-invalid={Boolean(errors.amount)} {...form.register("amount")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-currency">Currency</Label>
                <Select value={selectedCurrency} onValueChange={(value) => form.setValue("currency", value)}>
                  <SelectTrigger id="expense-currency" className="h-10! w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {CURRENCIES.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        {currency.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {errors.amount ? <p className="text-xs text-destructive">{errors.amount.message}</p> : null}
            {selectedCurrency !== data.currency ? <p className="text-xs text-muted-foreground">Converted to {data.currency} when saved, using the rate for the expense date where available.</p> : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="expense-category">Category</Label>
                <Select value={form.watch("category")} onValueChange={(value) => form.setValue("category", value as ExpenseCategory)}>
                  <SelectTrigger id="expense-category" className="h-10! w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((category) => (
                      <SelectItem key={category.value} value={category.value}>
                        {category.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-date">Date</Label>
                <Input id="expense-date" type="date" className="h-10" aria-invalid={Boolean(errors.spentOn)} {...form.register("spentOn")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expense-kind">Type</Label>
              <Select value={form.watch("kind")} onValueChange={(value) => form.setValue("kind", value as "PLANNED" | "ACTUAL")}>
                <SelectTrigger id="expense-kind" className="h-10! w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTUAL">Actual — money already spent</SelectItem>
                  <SelectItem value="PLANNED">Planned — a cost you expect</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </form>
          <DialogFooter>
            <Button variant="ghost" size="lg" className="h-10" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" form="expense-form" size="lg" className="h-10" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : null} Save expense
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
