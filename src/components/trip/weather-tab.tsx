"use client";

import { useQuery } from "@tanstack/react-query";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Sun, TriangleAlert, Wind, type LucideIcon } from "lucide-react";
import { ErrorState, SourceNote } from "@/components/common/states";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage, qs } from "@/lib/client/api";
import { formatDate } from "@/lib/dates";
import type { DestinationDTO, TripDTO, WeatherIcon, WeatherReport } from "@/types";

const ICONS: Record<WeatherIcon, LucideIcon> = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };
const degrees = (value: number) => `${Math.round(value)}°C`;

function DestinationWeather({ destination, trip }: { destination: DestinationDTO; trip: TripDTO }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["weather", destination.latitude, destination.longitude],
    queryFn: () => api<WeatherReport>(`/api/weather?${qs({ lat: destination.latitude, lng: destination.longitude })}`),
    staleTime: 15 * 60_000,
  });

  const days = trip.days.filter((day) => day.destinationId === destination.id);
  const from = days[0]?.date ?? trip.startDate;
  const to = days.at(-1)?.date ?? trip.endDate;

  return (
    <section>
      <h3 className="text-xl font-semibold">{destination.name}</h3>
      <p className="text-sm text-muted-foreground">
        {formatDate(from, { day: "numeric", month: "short" })} – {formatDate(to, { day: "numeric", month: "short" })}
      </p>
      <div className="mt-3">
        {isLoading ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : error || !data ? (
          <ErrorState title="The forecast could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />
        ) : (
          (() => {
            const inTrip = data.daily.filter((day) => day.date >= from && day.date <= to);
            const CurrentIcon = data.current ? ICONS[data.current.icon] : Cloud;
            return (
              <div className="space-y-3">
                {data.stale ? (
                  <p role="alert" className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" /> The weather service could not be reached. This is a saved forecast from {formatDate(data.fetchedAt.slice(0, 10))} and may be out of date.
                  </p>
                ) : null}
                {data.current ? (
                  <div className="flex items-center gap-4 rounded-2xl border bg-card p-4">
                    <CurrentIcon className="size-9 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Right now</p>
                      <p className="text-lg font-semibold">
                        {degrees(data.current.temperature)} · {data.current.condition}
                      </p>
                    </div>
                  </div>
                ) : null}
                {inTrip.length ? (
                  <ul className="divide-y rounded-2xl border bg-card">
                    {inTrip.map((day) => {
                      const Icon = ICONS[day.icon];
                      return (
                        <li key={day.date} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                          <span className="w-28 font-medium">{formatDate(day.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                          <span className="flex min-w-36 flex-1 items-center gap-2">
                            <Icon className="size-4 text-primary" /> {day.condition}
                            {day.severe ? <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Severe</span> : null}
                          </span>
                          <span className="tabular-nums">
                            {degrees(day.tempMax)} <span className="text-muted-foreground">/ {degrees(day.tempMin)}</span>
                          </span>
                          {day.precipitationProbability != null ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Droplets className="size-3.5" /> {day.precipitationProbability}%
                            </span>
                          ) : null}
                          {day.windMax != null ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Wind className="size-3.5" /> {Math.round(day.windMax)} km/h
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-2xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
                    {data.horizonEnd && from > data.horizonEnd
                      ? `Forecasts only reach ${formatDate(data.horizonEnd)}. Check back closer to your trip — we do not guess the weather beyond that.`
                      : "These dates are outside the available forecast."}
                  </p>
                )}
                {inTrip.length && data.horizonEnd && to > data.horizonEnd ? <p className="text-xs text-muted-foreground">Later days are beyond the forecast range ({formatDate(data.horizonEnd)}) and are not shown.</p> : null}
                <SourceNote>
                  Forecast by {data.provider}, fetched {formatDate(data.fetchedAt.slice(0, 10))}. Times and dates are local to {data.timezone}.
                </SourceNote>
              </div>
            );
          })()
        )}
      </div>
    </section>
  );
}

export function WeatherTab({ trip }: { trip: TripDTO }) {
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      {trip.destinationList.map((destination) => (
        <DestinationWeather key={destination.id} destination={destination} trip={trip} />
      ))}
    </div>
  );
}
