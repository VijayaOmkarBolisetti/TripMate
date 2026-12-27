"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownUp, Bike, Bus, Car, CarTaxiFront, Clock, Footprints, MapPinOff, Plane, Route, Ruler, TrainFront, TramFront, Waypoints, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { DateField, ExternalLinkButton, Field, Notice, SearchPanel, SuggestionButtons, usePlaceParam, useReplaceParams } from "@/components/explore/shared";
import { TripMap } from "@/components/maps/trip-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDistance, formatDuration, localISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { GeoResult, RouteResult, TransportOption } from "@/types";

interface TransportResponse {
  straightLineMeters: number;
  options: TransportOption[];
  drivingRoute: RouteResult | null;
}

const MODE_ICONS: Record<string, LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  rental_car: Car,
  rental_bike: Bike,
  taxi: CarTaxiFront,
  public_transport: TramFront,
  cycling: Bike,
  walking: Footprints,
};

const SUGGESTED_ROUTES = [
  { from: "Delhi", to: "Jaipur" },
  { from: "Mumbai", to: "Goa" },
  { from: "Tokyo", to: "Kyoto" },
  { from: "Lisbon", to: "Porto" },
];

const ROAD_MODES = ["bus", "rental_car", "rental_bike", "taxi"];

function basisLabel(basis: "routed" | "straight_line" | "rough_estimate", mode: string): string {
  if (basis === "straight_line") return "straight-line";
  if (basis === "rough_estimate") return "rough estimate";
  return ROAD_MODES.includes(mode) ? "road route" : "routed";
}

function providerLabel(name: string): string {
  if (name.startsWith("Google Maps")) return `Open ${name}`;
  if (name.startsWith("Search")) return name;
  return `Check prices on ${name}`;
}

const toPoint = (place: GeoResult) => ({ name: place.name.slice(0, 200), lat: place.latitude, lng: place.longitude, countryCode: place.countryCode?.length === 2 ? place.countryCode : null });

export function TransportView() {
  const from = usePlaceParam("from");
  const to = usePlaceParam("to");
  const replaceParams = useReplaceParams();
  const [today] = useState(() => localISODate(new Date()));
  const [date, setDate] = useState<string | undefined>();

  const swap = () => {
    from.pick(to.place);
    to.pick(from.place);
    replaceParams({ from: to.place?.name ?? null, to: from.place?.name ?? null });
  };

  const resolving = from.isLoading || to.isLoading;
  const missing = [from, to].find((side) => side.notFound);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Getting there" description="Compare ways to travel between two places — real route distances where a route exists, and links to check fares yourself." />
      <SearchPanel>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_12rem] md:items-end">
          <Field label="From" htmlFor="transport-from">
            <DestinationSearch id="transport-from" keepValue value={from.place?.displayName ?? ""} onSelect={from.select} onClear={from.clear} placeholder="Starting point" aria-label="From" />
          </Field>
          <Button variant="outline" size="icon-lg" className="mx-auto size-10 rounded-full" onClick={swap} disabled={!from.place && !to.place} aria-label="Swap from and to">
            <ArrowDownUp className="md:rotate-90" />
          </Button>
          <Field label="To" htmlFor="transport-to">
            <DestinationSearch id="transport-to" keepValue value={to.place?.displayName ?? ""} onSelect={to.select} onClear={to.clear} placeholder="Destination" aria-label="To" />
          </Field>
          <DateField label="Travel date (optional)" value={date} onChange={setDate} min={today} placeholder="Any date" />
        </div>
      </SearchPanel>

      {from.place && to.place ? (
        <TransportResults from={from.place} to={to.place} date={date} />
      ) : resolving ? (
        <TransportSkeleton />
      ) : missing ? (
        <EmptyState icon={MapPinOff} title={`We could not find “${missing.name}”`} description="Check the spelling or pick the place from the search suggestions above." />
      ) : (
        <EmptyState
          icon={Waypoints}
          title={from.place ? "Now choose where you are going" : to.place ? "Now choose where you are starting" : "Choose a start and a destination"}
          description="Pick both places above, or try one of these routes."
          action={<SuggestionButtons items={SUGGESTED_ROUTES.map((route) => ({ label: `${route.from} to ${route.to}`, onPick: () => replaceParams(route) }))} />}
        />
      )}
    </div>
  );
}

function TransportSkeleton() {
  return (
    <div className="gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]" aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="hidden h-[28rem] rounded-2xl lg:block" />
    </div>
  );
}

function TransportResults({ from, to, date }: { from: GeoResult; to: GeoResult; date: string | undefined }) {
  const samePlace = from.latitude === to.latitude && from.longitude === to.longitude;
  const query = useQuery({
    queryKey: ["transport", from.latitude, from.longitude, to.latitude, to.longitude, from.name, to.name, date ?? null],
    queryFn: () => api<TransportResponse>("/api/transport", { method: "POST", body: { from: toPoint(from), to: toPoint(to), date } }),
    enabled: !samePlace,
    staleTime: 10 * 60_000,
  });

  if (samePlace) return <EmptyState icon={Waypoints} title="Start and destination are the same place" description="Choose two different places to compare ways of travelling between them." />;
  if (query.isPending) return <TransportSkeleton />;
  if (query.isError) return <ErrorState title="Could not load transport options" message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  const { options, drivingRoute, straightLineMeters } = query.data;
  const sorted = [...options].sort((a, b) => Number(b.available) - Number(a.available));
  const endpoints: [number, number][] = [
    [from.latitude, from.longitude],
    [to.latitude, to.longitude],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-xl font-semibold">
          {from.name} to {to.name}
          {date ? <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">on {formatDate(date)}</span> : null}
        </h2>
        <p className="text-sm text-muted-foreground">
          {formatDistance(straightLineMeters)} in a straight line
          {drivingRoute ? ` · ${formatDistance(drivingRoute.distanceMeters)} by road` : ""}
        </p>
      </div>

      <Notice>
        Fares, timetables and seat availability are not shown — no booking provider is connected. Each distance and time below is labelled with how it was worked out; use the links to check real prices and schedules.
      </Notice>

      <div className="gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-start">
        {sorted.length ? (
          <ul className="space-y-3">
            {sorted.map((option) => (
              <OptionRow key={option.mode} option={option} />
            ))}
          </ul>
        ) : (
          <EmptyState icon={Route} title="No transport options were returned" description="Try a different pair of places." />
        )}
        <div className="mt-6 space-y-2 lg:sticky lg:top-20 lg:mt-0">
          <TripMap
            className="h-80 rounded-2xl border lg:h-[28rem]"
            markers={[
              { id: "from", lat: from.latitude, lng: from.longitude, title: from.name, category: "destination", label: "A", subtitle: "Start" },
              { id: "to", lat: to.latitude, lng: to.longitude, title: to.name, category: "destination", label: "B", subtitle: "Destination" },
            ]}
            routes={[drivingRoute ? { id: "driving", path: drivingRoute.path } : { id: "straight", path: endpoints, dashed: true, color: "#64748b" }]}
          />
          <SourceNote>
            {drivingRoute
              ? `Solid line: driving route from ${drivingRoute.provider} (${formatDistance(drivingRoute.distanceMeters)}, about ${formatDuration(drivingRoute.durationSeconds)} without stops).`
              : "Dashed line: straight line between the two places — no road route is available, so this is not a route."}
          </SourceNote>
        </div>
      </div>
    </div>
  );
}

function OptionRow({ option }: { option: TransportOption }) {
  const Icon = MODE_ICONS[option.mode] ?? Route;
  const routed = option.distanceBasis === "routed" || option.durationBasis === "routed";
  return (
    <li className={cn("rounded-2xl border p-4", option.available ? "bg-card" : "border-dashed bg-muted/40")}>
      <div className="flex gap-3 sm:gap-4">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", option.available ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
          <Icon className="size-5" />
        </span>
        <div className={cn("min-w-0 flex-1", !option.available && "text-muted-foreground")}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-sans text-base font-semibold">{option.label}</h3>
            {option.available ? (
              <Badge className={routed ? "bg-success/10 text-success" : "bg-brand-soft text-accent-foreground"}>{routed ? "Route found" : "Worth checking"}</Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Not available
              </Badge>
            )}
          </div>
          {option.available ? (
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div className="flex items-center gap-1.5">
                <Ruler className="size-3.5 text-muted-foreground" />
                <dt className="sr-only">Distance</dt>
                <dd>
                  {option.distanceMeters != null && option.distanceBasis ? (
                    <>
                      <span className="font-medium">{formatDistance(option.distanceMeters)}</span> <span className="text-muted-foreground">({basisLabel(option.distanceBasis, option.mode)})</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Distance not available</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="size-3.5 text-muted-foreground" />
                <dt className="sr-only">Duration</dt>
                <dd>
                  {option.durationSeconds != null && option.durationBasis ? (
                    <>
                      <span className="font-medium">{formatDuration(option.durationSeconds)}</span> <span className="text-muted-foreground">({basisLabel(option.durationBasis, option.mode)})</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Journey time not available</span>
                  )}
                </dd>
              </div>
            </dl>
          ) : null}
          {option.note ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{option.note}</p> : null}
          {option.available && option.providers.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {option.providers.map((provider) => (
                <ExternalLinkButton key={provider.name} href={provider.url}>
                  {providerLabel(provider.name)}
                </ExternalLinkButton>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
