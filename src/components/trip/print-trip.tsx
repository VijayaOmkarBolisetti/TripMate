"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { categoryStyle } from "@/constants/categories";
import { formatMoney } from "@/constants/currencies";
import { useTrip } from "@/hooks/use-trip";
import { errorMessage } from "@/lib/client/api";
import { formatDate, formatDateRange, formatDistance, formatDuration } from "@/lib/dates";

const STATUS_NOTE = { VERIFIED: "", UNVERIFIED: " (unverified — check it exists)", USER: "" } as const;

export function PrintTrip() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading, error, refetch } = useTrip(id);
  if (isLoading) return <PageSkeleton cards={2} />;
  if (error || !trip) return <ErrorState title="This trip could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-6 flex items-center justify-between gap-3 rounded-2xl border bg-card p-4">
        <Button asChild variant="ghost" size="lg" className="h-10">
          <Link href={`/trips/${trip.id}`}>
            <ArrowLeft /> Back to trip
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-muted-foreground sm:block">Choose “Save as PDF” in the print dialog.</p>
          <Button size="lg" className="h-10" onClick={() => window.print()}>
            <Printer /> Print or save as PDF
          </Button>
        </div>
      </div>

      <article className="space-y-8 text-sm">
        <header className="border-b pb-5">
          <h1 className="text-3xl font-semibold">{trip.title}</h1>
          <p className="mt-2 text-muted-foreground">
            {trip.destinationList.map((destination) => destination.name).join(" → ")} · {formatDateRange(trip.startDate, trip.endDate)} · {trip.totalDays} days · {trip.travellerCount} travellers
          </p>
          {trip.overview ? <p className="mt-3 leading-relaxed">{trip.overview}</p> : null}
        </header>

        {trip.days.length ? (
          trip.days.map((day) => (
            <section key={day.id} className="break-inside-avoid-page">
              <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Day {day.dayNumber} · {formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <h2 className="mt-1 text-xl font-semibold">{day.title}</h2>
              {day.summary ? <p className="mt-1 text-muted-foreground">{day.summary}</p> : null}
              {day.weatherNote ? <p className="mt-1 text-xs text-muted-foreground">Weather: {day.weatherNote}</p> : null}
              <ol className="mt-3 space-y-3">
                {day.activities.map((activity, index) => (
                  <li key={activity.id} className="grid break-inside-avoid grid-cols-[5.5rem_1fr] gap-3">
                    <span className="pt-0.5 text-xs font-medium tabular-nums">
                      {activity.startTime ?? "—"}
                      {activity.endTime ? `–${activity.endTime}` : ""}
                    </span>
                    <div>
                      <p className="font-semibold">
                        {index + 1}. {activity.name}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {categoryStyle(activity.category).label}
                          {STATUS_NOTE[activity.sourceStatus]}
                        </span>
                      </p>
                      {activity.description ? <p className="mt-0.5 leading-relaxed">{activity.description}</p> : null}
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {[
                          activity.address,
                          activity.travelMeters != null && activity.travelSeconds != null ? `${formatDuration(activity.travelSeconds)} / ${formatDistance(activity.travelMeters)} from previous stop` : null,
                          activity.estimatedCost ? `${activity.sourceStatus === "USER" ? "" : "approx. "}${formatMoney(activity.estimatedCost, activity.currency ?? trip.currency)}` : null,
                          activity.rainAlternative ? `If it rains: ${activity.rainAlternative}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))
        ) : (
          <p className="text-muted-foreground">This trip does not have an itinerary yet.</p>
        )}

        <footer className="border-t pt-4 text-xs text-muted-foreground">
          Costs are rough estimates, not confirmed prices. Opening hours and availability are not checked — confirm before you go. Map data © OpenStreetMap contributors.
        </footer>
      </article>
    </div>
  );
}
