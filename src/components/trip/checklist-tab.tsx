"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks, Loader2, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ErrorState, SourceNote } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import type { ChecklistItemDTO } from "@/types";

type Response = { items: ChecklistItemDTO[] };

export function ChecklistTab({ tripId }: { tripId: string }) {
  const queryClient = useQueryClient();
  const key = useMemo(() => ["checklist", tripId], [tripId]);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: async () => (await api<Response>(`/api/trips/${tripId}/checklist`)).items });
  const [label, setLabel] = useState("");
  const setItems = (items: ChecklistItemDTO[]) => queryClient.setQueryData(key, items);
  const onError = (mutationError: unknown) => toast.error(errorMessage(mutationError));

  const toggle = useMutation({
    mutationFn: ({ id, checked }: { id: string; checked: boolean }) => api(`/api/checklist/items/${id}`, { method: "PATCH", body: { checked } }),
    onMutate: async ({ id, checked }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistItemDTO[]>(key);
      queryClient.setQueryData<ChecklistItemDTO[]>(key, (items) => items?.map((item) => (item.id === id ? { ...item, checked } : item)));
      return { previous };
    },
    onError: (mutationError, _variables, context) => {
      if (context?.previous) setItems(context.previous);
      onError(mutationError);
    },
  });
  const add = useMutation({
    mutationFn: (text: string) => api<Response>(`/api/trips/${tripId}/checklist`, { method: "POST", body: { label: text, category: "My items" } }),
    onSuccess: (response) => {
      setItems(response.items);
      setLabel("");
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/checklist/items/${id}`, { method: "DELETE" }),
    onSuccess: (_result, id) => queryClient.setQueryData<ChecklistItemDTO[]>(key, (items) => items?.filter((item) => item.id !== id)),
    onError,
  });
  const refresh = useMutation({
    mutationFn: () => api<Response>(`/api/trips/${tripId}/checklist`, { method: "PUT" }),
    onSuccess: (response) => {
      setItems(response.items);
      toast.success("Suggestions updated for your current trip details. Your own items and ticks were kept.");
    },
    onError,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-12 rounded-xl" />
        ))}
      </div>
    );
  }
  if (error || !data) return <ErrorState title="The checklist could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  const groups = new Map<string, ChecklistItemDTO[]>();
  for (const item of data) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  const done = data.filter((item) => item.checked).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ListChecks className="size-4 text-primary" /> {done} of {data.length} done
          </p>
          <Button variant="outline" size="sm" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            {refresh.isPending ? <Loader2 className="animate-spin" /> : <RefreshCcw />} Refresh suggestions
          </Button>
        </div>
        <Progress value={data.length ? (done / data.length) * 100 : 0} className="mt-3 h-1.5" aria-label="Checklist progress" />
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (label.trim()) add.mutate(label.trim());
        }}
      >
        <Input className="h-10" placeholder="Add your own item" maxLength={160} value={label} onChange={(event) => setLabel(event.target.value)} aria-label="New checklist item" />
        <Button type="submit" size="lg" className="h-10" disabled={add.isPending || !label.trim()}>
          {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Add
        </Button>
      </form>

      {[...groups.entries()].map(([category, items]) => (
        <section key={category}>
          <h3 className="mb-2 font-sans text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{category}</h3>
          <ul className="divide-y rounded-2xl border bg-card">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-3 px-4 py-3">
                <Checkbox id={`item-${item.id}`} className="mt-0.5" checked={item.checked} onCheckedChange={(checked) => toggle.mutate({ id: item.id, checked: checked === true })} />
                <label htmlFor={`item-${item.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <span className={cn("block text-sm", item.checked && "text-muted-foreground line-through")}>{item.label}</span>
                  {item.note ? <span className="mt-0.5 block text-xs text-muted-foreground">{item.note}</span> : null}
                </label>
                {item.isCustom ? (
                  <Button variant="ghost" size="icon" aria-label={`Delete ${item.label}`} onClick={() => remove.mutate(item.id)}>
                    <Trash2 />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <SourceNote>Suggestions are based on your destination, dates, travellers and the forecast. Entry, visa and health requirements change — confirm them with official sources before you travel.</SourceNote>
    </div>
  );
}
