"use client";

import { Check, Minus, Plus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Multi- or single-select pill group used across the wizard. */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  icons,
  multiple = true,
  label,
}: {
  options: readonly { value: T; label: string; hint?: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  icons?: Partial<Record<T, LucideIcon>>;
  multiple?: boolean;
  label: string;
}) {
  const toggle = (option: T) => {
    if (!multiple) return onChange([option]);
    onChange(value.includes(option) ? value.filter((entry) => entry !== option) : [...value, option]);
  };
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const selected = value.includes(option.value);
        const Icon: LucideIcon | undefined = icons?.[option.value];
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => toggle(option.value)}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              selected ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:border-primary/40 hover:bg-accent",
            )}
          >
            {selected ? <Check className="size-4" /> : Icon ? <Icon className="size-4 text-muted-foreground" /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Single-select cards with a title and a hint line. */
export function OptionCards<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string; hint?: string }[]; value: string; onChange: (next: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-3 sm:grid-cols-2">
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              selected ? "border-primary bg-accent" : "hover:border-primary/40",
            )}
          >
            <span>
              <span className="block text-sm font-semibold">{option.label}</span>
              {option.hint ? <span className="mt-0.5 block text-xs text-muted-foreground">{option.hint}</span> : null}
            </span>
            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", selected ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
              {selected ? <Check className="size-3" /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Counter({ label, hint, value, onChange, min = 0, max = 30 }: { label: string; hint: string; value: number; onChange: (next: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="grid size-9 place-items-center rounded-full border transition-colors hover:bg-muted disabled:opacity-40"
        >
          <Minus className="size-4" />
        </button>
        <span className="w-6 text-center text-base font-semibold tabular-nums" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="grid size-9 place-items-center rounded-full border transition-colors hover:bg-muted disabled:opacity-40"
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function StepHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-semibold sm:text-3xl">{title}</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  return children ? (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {children}
    </p>
  ) : null;
}

export function SummaryRow({ label, children, onEdit }: { label: string; children: ReactNode; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
        <div className="mt-1 text-sm">{children}</div>
      </div>
      <button type="button" onClick={onEdit} className="shrink-0 text-sm font-medium text-primary hover:underline">
        Edit
      </button>
    </div>
  );
}
