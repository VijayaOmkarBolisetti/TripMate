"use client";

import { Bookmark, CalendarDays, Copy, Download, FileText, Map as MapIcon, MoreHorizontal, Pencil, Plus, Share2, Trash2, Users, Wallet, Luggage, RefreshCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { PlaceImage } from "@/components/common/place-image";
import { EmptyState, ErrorState, PageHeader } from "@/components/common/states";
import { DeleteTripDialog, ShareDialog, useDuplicateTrip } from "@/components/trip/trip-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney } from "@/constants/currencies";
import { useTrips } from "@/hooks/use-trip";
import { errorMessage } from "@/lib/client/api";
import { formatDateRange } from "@/lib/dates";
import type { TripPhase, TripSummaryDTO } from "@/types";

const PHASES: { value: TripPhase; label: string; empty: string }[] = [
  { value: "upcoming", label: "Upcoming", empty: "No upcoming trips yet." },
  { value: "ongoing", label: "Ongoing", empty: "You are not on a trip right now." },
  { value: "completed", label: "Completed", empty: "Trips you have finished will appear here." },
  { value: "draft", label: "Drafts", empty: "Trips without an itinerary yet will appear here." },
];

function TripCard({ trip, onShare, onDelete, onDuplicate }: { trip: TripSummaryDTO; onShare: () => void; onDelete: () => void; onDuplicate: () => void }) {
  const where = trip.destinations.map((destination) => destination.name).join(" → ");
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow hover:shadow-md">
      <Link href={`/trips/${trip.id}`} className="block" aria-label={`Open ${trip.title}`}>
        <PlaceImage src={trip.coverImageUrl} alt={trip.destinations[0]?.name ?? trip.title} category="destination" className="aspect-[16/9]" />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link href={`/trips/${trip.id}`} className="block truncate text-base font-semibold hover:text-primary">
              {trip.title}
            </Link>
            <p className="truncate text-sm text-muted-foreground">{where}</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-lg" aria-label={`Actions for ${trip.title}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}`}>
                  <MapIcon /> View itinerary &amp; map
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}?tab=budget`}>
                  <Wallet /> View expenses
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}/edit`}>
                  <Pencil /> Edit trip details
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}?regenerate=1`}>
                  <RefreshCcw /> Regenerate itinerary
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onDuplicate}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onShare}>
                <Share2 /> Share
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}/print`}>
                  <Download /> Download PDF
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" />
            <dd>
              {formatDateRange(trip.startDate, trip.endDate)} · {trip.totalDays}d
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="size-3.5" />
            <dd>{trip.travellerCount}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Wallet className="size-3.5" />
            <dd>{formatMoney(trip.budgetTotal, trip.currency)}</dd>
          </div>
        </dl>
        {trip.status === "DRAFT" ? (
          <Badge variant="secondary" className="mt-3 w-fit">
            <FileText /> Draft — no itinerary yet
          </Badge>
        ) : null}
      </div>
    </article>
  );
}

export function TripsView() {
  const { data: trips, isLoading, error, refetch } = useTrips();
  const duplicate = useDuplicateTrip();
  const [shareId, setShareId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TripSummaryDTO | null>(null);

  if (isLoading) return <PageSkeleton />;
  if (error || !trips) return <ErrorState title="Your trips could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  const byPhase = (phase: TripPhase) => {
    const list = trips.filter((trip) => trip.phase === phase);
    return phase === "completed" ? [...list].reverse() : list;
  };
  const firstWithTrips = PHASES.find((phase) => byPhase(phase.value).length)?.value ?? "upcoming";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Your travel"
        title="My trips"
        description="Everything you are planning, travelling and remembering."
        actions={
          <>
            <Button asChild variant="outline" size="lg" className="h-10">
              <Link href="/saved">
                <Bookmark /> Saved places
              </Link>
            </Button>
            <Button asChild size="lg" className="h-10">
              <Link href="/trips/new">
                <Plus /> Plan a trip
              </Link>
            </Button>
          </>
        }
      />

      {!trips.length ? (
        <EmptyState
          icon={Luggage}
          title="No trips yet"
          description="Tell us where and when, and get a day-by-day plan built from real places in about a minute."
          action={
            <Button asChild size="lg" className="h-10">
              <Link href="/trips/new">
                <Plus /> Plan your first trip
              </Link>
            </Button>
          }
        />
      ) : (
        <Tabs defaultValue={firstWithTrips}>
          <TabsList>
            {PHASES.map((phase) => (
              <TabsTrigger key={phase.value} value={phase.value}>
                {phase.label}
                <span className="ml-1 text-xs text-muted-foreground tabular-nums">{byPhase(phase.value).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {PHASES.map((phase) => {
            const list = byPhase(phase.value);
            return (
              <TabsContent key={phase.value} value={phase.value} className="mt-6">
                {list.length ? (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((trip) => (
                      <TripCard key={trip.id} trip={trip} onShare={() => setShareId(trip.id)} onDelete={() => setDeleting(trip)} onDuplicate={() => duplicate.mutate(trip.id)} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">{phase.empty}</p>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}

      <ShareDialog tripId={shareId} open={Boolean(shareId)} onOpenChange={(open) => !open && setShareId(null)} />
      <DeleteTripDialog trip={deleting} open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)} />
    </div>
  );
}
