"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api, qs } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import type { GeoResult } from "@/types";

interface DestinationSearchProps {
  onSelect: (place: GeoResult) => void;
  placeholder?: string;
  /** Text shown in the box (e.g. the currently selected place). */
  value?: string;
  onClear?: () => void;
  size?: "default" | "lg";
  autoFocus?: boolean;
  className?: string;
  /** Keep the chosen name in the box after selecting (single-value mode). */
  keepValue?: boolean;
  id?: string;
  "aria-label"?: string;
}

/** Place autocomplete backed by /api/places/autocomplete (OpenStreetMap, or Google when configured). */
export function DestinationSearch({ onSelect, placeholder = "Search a city, region, country or attraction", value, onClear, size = "default", autoFocus, className, keepValue, id, ...aria }: DestinationSearchProps) {
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const query = useDebouncedValue(text.trim(), 280);
  const searching = query.length >= 2 && query !== (value ?? "");

  // Keep the input in step with a controlled value (adjusted during render, not in an effect).
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value ?? "");
  }

  const { data, isFetching, isError } = useQuery({
    queryKey: ["autocomplete", query],
    queryFn: () => api<{ results: GeoResult[] }>(`/api/places/autocomplete?${qs({ q: query })}`),
    enabled: searching,
    staleTime: 5 * 60_000,
  });
  const results = searching ? (data?.results ?? []) : [];

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const choose = (place: GeoResult) => {
    onSelect(place);
    setText(keepValue ? place.displayName : "");
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border bg-background px-3 transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30",
          size === "lg" ? "h-14 text-base shadow-sm" : "h-10 text-sm",
        )}
      >
        <Search className={cn("shrink-0 text-muted-foreground", size === "lg" ? "size-5" : "size-4")} />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={aria["aria-label"] ?? placeholder}
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => Math.min(index + 1, results.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && open && results[active]) {
              event.preventDefault();
              choose(results[active]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {isFetching ? <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" /> : null}
        {text && !isFetching ? (
          <button
            type="button"
            aria-label="Clear"
            className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => {
              setText("");
              onClear?.();
            }}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {open && searching ? (
        <ul id={listId} role="listbox" className="absolute z-50 mt-2 max-h-80 w-full overflow-auto rounded-xl border bg-popover p-1.5 shadow-lg">
          {results.map((place, index) => (
            <li key={`${place.providerRef}-${index}`} role="option" aria-selected={index === active}>
              <button
                type="button"
                className={cn("flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left text-sm", index === active ? "bg-accent" : "hover:bg-muted")}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(place)}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{place.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {place.displayName.replace(`${place.name}, `, "")} · {place.kind.replace(/_/g, " ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!results.length && !isFetching ? (
            <li className="px-3 py-3 text-sm text-muted-foreground">{isError ? "Place search is unavailable right now. Please try again." : `No places found for “${query}”.`}</li>
          ) : null}
          {!results.length && isFetching ? <li className="px-3 py-3 text-sm text-muted-foreground">Searching…</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
