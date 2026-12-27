"use client";

import { useMutation } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, CalendarDays, ExternalLink, Info, List, Loader2, Map as MapIcon, MapPinOff, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { PlaceImage } from "@/components/common/place-image";
import { EmptyState } from "@/components/common/states";
import { TripMap, type MapMarker } from "@/components/maps/trip-map";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryStyle } from "@/constants/categories";
import { usePlaceFromQuery } from "@/hooks/use-place-from-query";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDistance, isoToLocalDate, localISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { GeoResult, PlaceResult } from "@/types";

export const PAGE_SIZE = 30;
export const SUGGESTED_PLACES = ["Goa", "Jaipur", "Kyoto", "Lisbon"];

/* ------------------------------------------------------------------ URL-backed place selection */

/** Updates query parameters in place (no history entry, no scroll jump). */
export function useReplaceParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const search = next.toString();
      router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );
}

/**
 * A place chosen either from the search box or from a `?q=Name` deep link. The exact place the
 * user picked wins over the name lookup, as long as the URL still names it.
 */
export function usePlaceParam(param = "q") {
  const { name, place: resolved, isLoading } = usePlaceFromQuery(param);
  const replaceParams = useReplaceParams();
  const [picked, setPicked] = useState<GeoResult | null>(null);
  const place = picked && picked.name === name ? picked : resolved;
  return {
    name,
    place,
    isLoading: !place && isLoading,
    notFound: name.length >= 2 && !isLoading && !place,
    /** Remember the exact place without touching the URL (the caller updates it). */
    pick: setPicked,
    select: (next: GeoResult) => {
      setPicked(next);
      replaceParams({ [param]: next.name });
    },
    suggest: (placeName: string) => replaceParams({ [param]: placeName }),
    clear: () => {
      setPicked(null);
      replaceParams({ [param]: null });
    },
  };
}

export type PlaceSelection = ReturnType<typeof usePlaceParam>;

/** Shows the "choose a destination" prompt until a place is resolved, then renders the results. */
export function PlaceGate({
  selection,
  icon,
  title,
  description,
  suggestions = SUGGESTED_PLACES,
  skeleton,
  children,
}: {
  selection: PlaceSelection;
  icon: LucideIcon;
  title: string;
  description: string;
  suggestions?: string[];
  skeleton?: ReactNode;
  children: (place: GeoResult) => ReactNode;
}) {
  if (selection.place) return <>{children(selection.place)}</>;
  if (selection.isLoading) return <>{skeleton ?? <ListSkeleton />}</>;
  const picks = <SuggestionButtons items={suggestions.map((name) => ({ label: name, onPick: () => selection.suggest(name) }))} />;
  if (selection.notFound) {
    return <EmptyState icon={MapPinOff} title={`We could not find “${selection.name}”`} description="Check the spelling, search again above, or try one of these places." action={picks} />;
  }
  return <EmptyState icon={icon} title={title} description={description} action={picks} />;
}

export function SuggestionButtons({ items }: { items: { label: string; onPick: () => void }[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {items.map((item) => (
        <Button key={item.label} variant="outline" size="lg" className="rounded-full px-4" onClick={item.onPick}>
          {item.label}
        </Button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ small building blocks */

/** The rounded panel that holds a page's search box and options. */
export function SearchPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl border bg-card p-4 shadow-xs sm:p-5", className)}>{children}</section>;
}

export function Field({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} className={className}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full bg-background data-[size=default]:h-10">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Date picker for plain "YYYY-MM-DD" values. `min` / `max` are inclusive. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  placeholder = "Select a date",
  className,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = value ? isoToLocalDate(value) : undefined;
  const anchor = value ?? min ?? max;
  return (
    <Field label={label} htmlFor={id} className={className}>
      <div className="flex items-center gap-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              id={id}
              type="button"
              className={cn(
                "flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-background px-3 text-left text-sm transition outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                !value && "text-muted-foreground",
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{value ? formatDate(value) : placeholder}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single"
              selected={selected}
              defaultMonth={anchor ? isoToLocalDate(anchor) : undefined}
              disabled={[...(min ? [{ before: isoToLocalDate(min) }] : []), ...(max ? [{ after: isoToLocalDate(max) }] : [])]}
              onSelect={(date) => {
                onChange(date ? localISODate(date) : undefined);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        {value ? (
          <Button variant="ghost" size="icon-lg" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange(undefined)}>
            <X />
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

export function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground/80 hover:border-foreground/25 hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Inline notice about what the data does and does not cover. */
export function Notice({ tone = "info", title, children, className }: { tone?: "info" | "warning"; title?: string; children: ReactNode; className?: string }) {
  const Icon = tone === "warning" ? TriangleAlert : Info;
  return (
    <div
      role={tone === "warning" ? "alert" : "note"}
      className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed", tone === "warning" ? "border-warning/40 bg-warning/10" : "border-primary/15 bg-brand-soft/60", className)}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warning" ? "text-warning" : "text-primary")} />
      <div className="min-w-0">
        {title ? <p className="font-medium">{title}</p> : null}
        <div className="text-foreground/80">{children}</div>
      </div>
    </div>
  );
}

export function ExternalLinkButton({ href, children, variant = "outline" }: { href: string; children: ReactNode; variant?: "outline" | "ghost" | "secondary" | "default" }) {
  return (
    <Button asChild variant={variant}>
      <a href={href} target="_blank" rel="noreferrer">
        {children}
        <ExternalLink className="size-3.5 opacity-70" />
      </a>
    </Button>
  );
}

export function ListSkeleton({ rows = 5, withMap = true }: { rows?: number; withMap?: boolean }) {
  return (
    <div className={cn("gap-6", withMap && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]")} aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex gap-4 rounded-2xl border p-4">
            <Skeleton className="size-20 shrink-0 rounded-xl sm:size-28" />
            <div className="flex-1 space-y-2.5 py-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
      {withMap ? <Skeleton className="hidden h-[32rem] rounded-2xl lg:block" /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ place cards */

export function placeId(place: Pick<PlaceResult, "provider" | "providerRef">): string {
  return `${place.provider}:${place.providerRef}`;
}

/** Saves a place to the signed-in user's list; asks guests to sign in. */
export function SavePlaceButton({ place }: { place: PlaceResult }) {
  const { status } = useSession();
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api("/api/saved-places", {
        method: "POST",
        body: {
          kind: "place",
          name: place.name.slice(0, 160),
          displayName: place.address?.slice(0, 240) ?? null,
          latitude: place.latitude,
          longitude: place.longitude,
          imageUrl: place.imageUrl ?? null,
          refKey: placeId(place).slice(0, 220),
        },
      }),
    onSuccess: () => {
      setSaved(true);
      toast.success(`Saved ${place.name}`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Button
      variant={saved ? "secondary" : "outline"}
      disabled={save.isPending || saved}
      onClick={(event) => {
        event.stopPropagation();
        if (status !== "authenticated") {
          toast.info("Sign in to save places");
          return;
        }
        save.mutate();
      }}
    >
      {save.isPending ? <Loader2 className="animate-spin" /> : saved ? <BookmarkCheck /> : <Bookmark />}
      {saved ? "Saved" : "Save"}
    </Button>
  );
}

/** Compact horizontal card for a real place. Only shows what the caller passes in. */
export function PlaceCard({
  place,
  selected,
  onSelect,
  distanceLabel,
  badges,
  children,
  actions,
}: {
  place: PlaceResult;
  selected: boolean;
  onSelect: () => void;
  /** e.g. "from Hampi" — appended to the distance. */
  distanceLabel?: string;
  badges?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const style = categoryStyle(place.category);
  const Icon = style.icon;
  return (
    <article
      id={`place-${placeId(place)}`}
      onClick={onSelect}
      className={cn(
        "flex scroll-mt-24 gap-3 rounded-2xl border bg-card p-3 transition sm:gap-4 sm:p-4",
        selected ? "border-primary/60 shadow-sm ring-3 ring-primary/15" : "hover:border-foreground/20 hover:shadow-sm",
      )}
    >
      <PlaceImage src={place.imageUrl} alt={place.name} category={place.category} sizes="112px" className="size-20 shrink-0 rounded-xl sm:size-28" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-medium" style={{ color: style.color }}>
            <Icon className="size-3.5" />
            {style.label}
          </span>
          {place.distanceMeters != null ? (
            <span>
              {formatDistance(place.distanceMeters)}
              {distanceLabel ? ` ${distanceLabel}` : ""}
            </span>
          ) : null}
        </p>
        <h3 className="mt-1 text-base leading-snug font-semibold sm:text-lg">
          <button type="button" className="rounded text-left outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50" aria-pressed={selected} onClick={onSelect}>
            {place.name}
          </button>
        </h3>
        {place.address ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{place.address}</p> : null}
        {badges ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{badges}</div> : null}
        {children ? <div className="mt-2 space-y-1.5 text-sm">{children}</div> : null}
        {actions ? (
          <div className="mt-3 flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
            {actions}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ list + map split view */

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

/**
 * Card list beside a sticky map on desktop; a List / Map toggle on small screens.
 * Selecting a card highlights its marker and the other way round. Renders 30 cards at a time.
 */
export function PlaceListMap<T extends PlaceResult>({
  items,
  origin,
  renderCard,
  markerSubtitle,
  empty,
}: {
  items: T[];
  /** The searched place, drawn as a reference marker. */
  origin: { name: string; latitude: number; longitude: number };
  renderCard: (item: T, state: { selected: boolean; onSelect: () => void }) => ReactNode;
  markerSubtitle?: (item: T) => string | undefined;
  empty: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const [view, setView] = useState<"list" | "map">("list");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const markers: MapMarker[] = [
    { id: "origin", lat: origin.latitude, lng: origin.longitude, title: origin.name, category: "destination", subtitle: "Search centre" },
    ...items.map((item) => ({ id: placeId(item), lat: item.latitude, lng: item.longitude, title: item.name, category: item.category, subtitle: markerSubtitle?.(item), description: item.description })),
  ];

  const selectFromMap = (id: string) => {
    if (id === "origin") return;
    setSelectedId(id);
    const index = items.findIndex((item) => placeId(item) === id);
    if (index >= limit) setLimit(Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE);
    // Wait for the card to render (it may be beyond the current page) before scrolling to it.
    window.setTimeout(() => document.getElementById(`place-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);
  };

  if (!items.length) return <>{empty}</>;

  const showList = isDesktop || view === "list";
  const showMap = isDesktop || view === "map";
  const visible = items.slice(0, limit);

  return (
    <div>
      <div className="mb-3 flex justify-end lg:hidden">
        <div className="inline-flex rounded-full border bg-muted p-0.5" role="group" aria-label="Switch between list and map">
          {(["list", "map"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition", view === option ? "bg-background shadow-xs" : "text-muted-foreground")}
            >
              {option === "list" ? <List className="size-4" /> : <MapIcon className="size-4" />}
              {option === "list" ? "List" : "Map"}
            </button>
          ))}
        </div>
      </div>
      <div className="gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-start">
        {showList ? (
          <div className="space-y-3">
            {visible.map((item) => {
              const id = placeId(item);
              return <div key={id}>{renderCard(item, { selected: id === selectedId, onSelect: () => setSelectedId(id) })}</div>;
            })}
            {items.length > limit ? (
              <div className="flex flex-col items-center gap-1 pt-2">
                <Button variant="outline" size="lg" className="px-5" onClick={() => setLimit((current) => current + PAGE_SIZE)}>
                  Show more
                </Button>
                <p className="text-xs text-muted-foreground">
                  Showing {visible.length} of {items.length}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
        {showMap ? (
          <div className="lg:sticky lg:top-20">
            <TripMap markers={markers} selectedId={selectedId} onSelect={selectFromMap} allowLocate className="h-[70vh] rounded-2xl border lg:h-[calc(100vh-7.5rem)] lg:min-h-96" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
