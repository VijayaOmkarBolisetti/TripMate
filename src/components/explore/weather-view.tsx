"use client";

import { useQuery } from "@tanstack/react-query";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Sun, Sunrise, Sunset, Thermometer, TriangleAlert, Umbrella, Wind, type LucideIcon } from "lucide-react";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { Notice, PlaceGate, SearchPanel, usePlaceParam } from "@/components/explore/shared";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage, qs } from "@/lib/client/api";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { GeoResult, WeatherDay, WeatherIcon, WeatherReport } from "@/types";

const ICONS: Record<WeatherIcon, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

const degrees = (value: number) => `${Math.round(value)}°`;
const isWet = (day: WeatherDay) => (day.precipitationProbability ?? 0) >= 60 || (day.precipitationMm ?? 0) >= 5 || ["rain", "storm", "snow"].includes(day.icon);
const formatTimestamp = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function WeatherView() {
  const selection = usePlaceParam();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Weather forecast" description="Current conditions and the daily forecast for any destination, so you can plan around the rain." />
      <SearchPanel>
        <DestinationSearch size="lg" keepValue value={selection.place?.displayName ?? ""} onSelect={selection.select} onClear={selection.clear} placeholder="Check the weather in…" />
      </SearchPanel>
      <PlaceGate selection={selection} icon={CloudSun} title="Choose a destination" description="Search for a place above to see its forecast, or start with one of these." skeleton={<WeatherSkeleton />}>
        {(place) => <WeatherResults place={place} />}
      </PlaceGate>
    </div>
  );
}

function WeatherSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-44 rounded-2xl" />
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-16 rounded-xl" />
      ))}
    </div>
  );
}

function WeatherResults({ place }: { place: GeoResult }) {
  const query = useQuery({
    queryKey: ["weather", place.latitude, place.longitude],
    queryFn: () => api<WeatherReport>(`/api/weather?${qs({ lat: place.latitude, lng: place.longitude })}`),
    staleTime: 15 * 60_000,
  });

  if (query.isPending) return <WeatherSkeleton />;
  if (query.isError) return <ErrorState title="Could not load the forecast" message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  const report = query.data;
  const severeDays = report.daily.filter((day) => day.severe);

  return (
    <div className="space-y-5">
      {report.stale ? (
        <Notice tone="warning" title="Showing a stored forecast">
          The weather provider could not be reached, so this is the last forecast we saved (fetched {formatTimestamp(report.fetchedAt)}). It may be out of date.
        </Notice>
      ) : null}

      {report.current ? <CurrentCard place={place} report={report} /> : <Notice>Current conditions are not available for {place.name} right now.</Notice>}

      {severeDays.length ? (
        <Notice tone="warning" title={`Rough weather in the forecast on ${severeDays.length} day${severeDays.length > 1 ? "s" : ""}`}>
          {severeDays.map((day) => formatDate(day.date, { weekday: "short", day: "numeric", month: "short" })).join(", ")}. These flags are worked out from the forecast itself (storms, very strong wind or very heavy rain)
          {report.warningsSupported ? "." : " — they are not official weather warnings."}
        </Notice>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">Daily forecast</h2>
          {report.horizonEnd ? <p className="text-sm text-muted-foreground">Forecasts reach about 16 days ahead — currently up to {formatDate(report.horizonEnd)}.</p> : null}
        </div>
        {report.daily.length ? (
          <ol className="divide-y overflow-hidden rounded-2xl border bg-card">
            {report.daily.map((day) => (
              <DayRow key={day.date} day={day} />
            ))}
          </ol>
        ) : (
          <EmptyState icon={Cloud} title="No daily forecast available" description="The provider returned no forecast days for this place." />
        )}
      </section>

      <div className="space-y-1">
        {!report.warningsSupported ? <SourceNote>Official weather warnings are not available from this provider. Check the local meteorological service before travelling in severe weather.</SourceNote> : null}
        <SourceNote>
          Weather data by {report.provider || "Open-Meteo"} · fetched {formatTimestamp(report.fetchedAt)} (your time) · temperatures in °C, wind in km/h · sunrise and sunset in local time ({report.timezone}).
        </SourceNote>
      </div>
    </div>
  );
}

function CurrentCard({ place, report }: { place: GeoResult; report: WeatherReport }) {
  const current = report.current!;
  const Icon = current.icon === "clear" && !current.isDay ? Moon : ICONS[current.icon];
  const stats = [
    { icon: Thermometer, label: "Feels like", value: current.apparentTemperature != null ? `${degrees(current.apparentTemperature)}C` : "Not available" },
    { icon: Droplets, label: "Humidity", value: current.humidity != null ? `${Math.round(current.humidity)}%` : "Not available" },
    { icon: Wind, label: "Wind", value: current.windSpeed != null ? `${Math.round(current.windSpeed)} km/h` : "Not available" },
  ];
  return (
    <section className="overflow-hidden rounded-2xl border bg-linear-to-br from-brand-soft to-card shadow-xs">
      <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex items-center gap-5">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-background/80 text-primary shadow-xs">
            <Icon className="size-8" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted-foreground">Now in {place.name}</p>
            <p className="font-heading text-5xl leading-none font-semibold tabular-nums">
              {degrees(current.temperature)}
              <span className="text-2xl text-muted-foreground">C</span>
            </p>
            <p className="mt-1 text-sm font-medium">{current.condition}</p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-4 sm:gap-8">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <stat.icon className="size-3.5" />
                {stat.label}
              </dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="border-t bg-background/50 px-5 py-2 text-xs text-muted-foreground sm:px-7">
        Observed {current.time.slice(11, 16) || current.time} local time ({report.timezone})
      </p>
    </section>
  );
}

function DayRow({ day }: { day: WeatherDay }) {
  const Icon = ICONS[day.icon];
  const wet = isWet(day);
  return (
    <li className={cn("px-4 py-3 sm:px-5", day.severe && "bg-warning/5")}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 md:grid-cols-[9rem_minmax(0,1fr)_6rem_minmax(0,1.6fr)]">
        <div>
          <p className="text-sm font-semibold">{formatDate(day.date, { weekday: "short", day: "numeric", month: "short" })}</p>
          {day.severe ? (
            <Badge className="mt-1 bg-warning/15 text-foreground">
              <TriangleAlert className="text-warning" />
              Rough weather
            </Badge>
          ) : null}
        </div>
        <p className="col-start-1 row-start-2 flex items-center gap-2 text-sm md:col-start-2 md:row-start-1">
          <Icon className="size-5 shrink-0 text-primary" />
          <span className="truncate">{day.condition}</span>
        </p>
        <p className="col-start-2 row-start-1 text-right text-base font-semibold tabular-nums md:col-start-3 md:text-left">
          {degrees(day.tempMax)} <span className="font-normal text-muted-foreground">/ {degrees(day.tempMin)}</span>
        </p>
        <dl className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground md:col-span-1 md:col-start-4 md:row-start-1 md:justify-end">
          <Stat icon={Umbrella} label="Chance of rain" value={day.precipitationProbability != null ? `${Math.round(day.precipitationProbability)}%` : null} />
          <Stat icon={Droplets} label="Precipitation" value={day.precipitationMm != null ? `${day.precipitationMm.toFixed(1)} mm` : null} />
          <Stat icon={Wind} label="Max wind" value={day.windMax != null ? `${Math.round(day.windMax)} km/h` : null} />
          <Stat icon={Sunrise} label="Sunrise" value={day.sunrise} />
          <Stat icon={Sunset} label="Sunset" value={day.sunset} />
        </dl>
      </div>
      {day.severe || wet ? (
        <p className="mt-2 text-xs text-foreground/80">
          {day.severe ? "Suggestion: plan indoor activities and keep travel flexible on this day." : "Suggestion: rain is likely — have an indoor option ready, such as a museum, market or café."}
        </p>
      ) : null}
    </li>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | null }) {
  if (value == null) return null;
  return (
    <div className="flex items-center gap-1" title={label}>
      <Icon className="size-3.5" aria-hidden />
      <dt className="sr-only">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
