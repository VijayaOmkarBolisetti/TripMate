"use client";

import { Bed, CalendarDays, Copy, Download, Gem, Loader2, MoreHorizontal, Pencil, RefreshCcw, Route, Share2, Sparkles, Trash2, Users, UtensilsCrossed, Wallet, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { PlaceImage } from "@/components/common/place-image";
import { ErrorState } from "@/components/common/states";
import { BudgetTab } from "@/components/budget/budget-tab";
import { ItineraryTab } from "@/components/itinerary/itinerary-tab";
import { ChecklistTab } from "@/components/trip/checklist-tab";
import { DeleteTripDialog, ShareDialog, useDuplicateTrip } from "@/components/trip/trip-dialogs";
import { WeatherTab } from "@/components/trip/weather-tab";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney } from "@/constants/currencies";
import { labelOf, PACES, TRAVELLER_TYPES } from "@/constants/trip";
import { useTrip, useTripAction } from "@/hooks/use-trip";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateRange } from "@/lib/dates";
import type { TripDTO } from "@/types";

const SOURCE_LABEL: Record<string, string> = {
  gemini: "Planned by AI (Gemini) from real map places",
  anthropic: "Planned by AI (Claude) from real map places",
  rules: "Arranged from map data without AI",
};

const TABS = ["itinerary", "budget", "checklist", "weather", "explore"] as const;
type TabValue = (typeof TABS)[number];

export function TripHeader({ trip, actions }: { trip: TripDTO; actions?: React.ReactNode }) {
  const people = trip.travellers;
  return (
    <header className="overflow-hidden rounded-3xl border bg-card">
      <div className="grid md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="p-5 sm:p-7">
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{trip.destinationList.map((destination) => destination.name).join(" → ") || "Trip"}</p>
          <h1 className="mt-1.5 text-3xl leading-tight font-semibold sm:text-4xl">{trip.title}</h1>
          <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="size-4" />
              <dd>
                {formatDateRange(trip.startDate, trip.endDate)} · {trip.totalDays} {trip.totalDays === 1 ? "day" : "days"}
                {trip.flexibleDates ? " · flexible" : ""}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <Users className="size-4" />
              <dd>
                {people.adults} adults{people.children ? `, ${people.children} children` : ""}
                {people.infants ? `, ${people.infants} infants` : ""} · {labelOf(TRAVELLER_TYPES, trip.travellerType)}
              </dd>
            </div>
            {!trip.readOnly ? (
              <div className="flex items-center gap-1.5">
                <Wallet className="size-4" />
                <dd>{formatMoney(trip.budgetTotal, trip.currency)} budget</dd>
              </div>
            ) : null}
          </dl>
          {trip.overview ? <p className="mt-4 max-w-3xl text-sm leading-relaxed text-foreground/80">{trip.overview}</p> : null}
          {trip.summary ? <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">{trip.summary}</p> : null}
          <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>
          {trip.generationSource ? (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5" /> {SOURCE_LABEL[trip.generationSource] ?? trip.generationSource}. Costs and times are suggestions, not bookings.
              {trip.destinationList[0]?.timezone ? ` Times are local (${trip.destinationList[0].timezone}).` : ""}
            </p>
          ) : null}
        </div>
        <PlaceImage src={trip.coverImageUrl} alt={trip.destinationList[0]?.name ?? trip.title} category="destination" sizes="(max-width: 768px) 100vw, 288px" priority className="hidden min-h-56 md:block" />
      </div>
    </header>
  );
}

function ExploreTab({ trip }: { trip: TripDTO }) {
  const links = [
    { href: "/explore/hidden-gems", label: "Hidden gems", description: "Lesser-known spots around your destination.", icon: Gem },
    { href: "/explore/hotels", label: "Stays", description: "Hotels, hostels and homestays with booking links.", icon: Bed },
    { href: "/explore/restaurants", label: "Food", description: "Restaurants, cafés and street food nearby.", icon: UtensilsCrossed },
  ];
  return (
    <div className="space-y-8">
      {trip.destinationList.map((destination) => (
        <section key={destination.id}>
          <h3 className="text-xl font-semibold">{destination.name}</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {links.map(({ href, label, description, icon: Icon }) => (
              <Link key={href} href={`${href}?q=${encodeURIComponent(destination.name)}`} className="group flex items-start gap-3 rounded-2xl border bg-card p-4 transition-shadow hover:shadow-md">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-sm font-semibold">
                    {label} <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <Link href="/explore/transport" className="group flex items-start gap-3 rounded-2xl border bg-card p-4 transition-shadow hover:shadow-md sm:max-w-md">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Route className="size-5" />
        </span>
        <span>
          <span className="block text-sm font-semibold">Transport planner</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">Compare ways to get{trip.startLocationName ? ` from ${trip.startLocationName.split(",")[0]}` : ""} to your destination.</span>
        </span>
      </Link>
    </div>
  );
}

export function TripWorkspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: trip, isLoading, error, refetch } = useTrip(id);
  const duplicate = useDuplicateTrip();
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenOpen, setRegenOpen] = useState(searchParams.get("regenerate") === "1");
  const [keepEdited, setKeepEdited] = useState(true);
  const [pace, setPace] = useState<string | null>(null);

  const generate = useTripAction<{ keepEdited: boolean; pace?: string }>(id, (body) => api<{ trip: TripDTO; warnings: string[] }>(`/api/trips/${id}/generate`, { method: "POST", body }), { success: "Your itinerary is ready" });

  const requested = searchParams.get("tab");
  const tab: TabValue = TABS.includes(requested as TabValue) ? (requested as TabValue) : "itinerary";
  const setTab = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("regenerate");
    if (value === "itinerary") params.delete("tab");
    else params.set("tab", value);
    router.replace(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false });
  };

  if (isLoading) return <PageSkeleton cards={3} />;
  if (error || !trip) return <ErrorState title="This trip could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  const hasEdits = trip.days.some((day) => day.userModified);
  const hasItinerary = trip.days.length > 0;

  return (
    <div className="space-y-6">
      <TripHeader
        trip={trip}
        actions={
          <>
            <Button size="lg" className="h-10" onClick={() => (hasItinerary ? setRegenOpen(true) : generate.mutate({ keepEdited: false }))} disabled={generate.isPending}>
              {generate.isPending ? <Loader2 className="animate-spin" /> : hasItinerary ? <RefreshCcw /> : <Sparkles />}
              {generate.isPending ? "Building…" : hasItinerary ? "Regenerate" : "Generate itinerary"}
            </Button>
            <Button variant="outline" size="lg" className="h-10" onClick={() => setShareOpen(true)}>
              <Share2 /> {trip.share ? "Shared" : "Share"}
            </Button>
            <Button asChild variant="outline" size="lg" className="h-10">
              <Link href={`/trips/${trip.id}/print`}>
                <Download /> PDF
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon-lg" className="size-10" aria-label="More trip actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuItem asChild>
                  <Link href={`/trips/${trip.id}/edit`}>
                    <Pencil /> Edit trip details
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => duplicate.mutate(trip.id)}>
                  <Copy /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                  <Trash2 /> Delete trip
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {generate.isPending ? (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
          <Loader2 className="size-4 animate-spin" /> Gathering real places, checking the forecast and arranging your days. This usually takes 20–90 seconds.
        </p>
      ) : null}

      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 sm:mx-0 sm:overflow-visible sm:px-0">
          <TabsList>
            <TabsTrigger value="itinerary">Itinerary</TabsTrigger>
            <TabsTrigger value="budget">Budget</TabsTrigger>
            <TabsTrigger value="checklist">Checklist</TabsTrigger>
            <TabsTrigger value="weather">Weather</TabsTrigger>
            <TabsTrigger value="explore">Stays &amp; food</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="itinerary" className="mt-6">
          <ItineraryTab trip={trip} onGenerate={() => generate.mutate({ keepEdited: false })} generating={generate.isPending} />
        </TabsContent>
        <TabsContent value="budget" className="mt-6">
          <BudgetTab trip={trip} />
        </TabsContent>
        <TabsContent value="checklist" className="mt-6">
          <ChecklistTab tripId={trip.id} />
        </TabsContent>
        <TabsContent value="weather" className="mt-6">
          <WeatherTab trip={trip} />
        </TabsContent>
        <TabsContent value="explore" className="mt-6">
          <ExploreTab trip={trip} />
        </TabsContent>
      </Tabs>

      <Dialog open={regenOpen} onOpenChange={setRegenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate the itinerary</DialogTitle>
            <DialogDescription>Builds a fresh plan from current map data and the forecast. To redo just one day, use “Regenerate day” on that day instead.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="regen-pace">Travel pace</Label>
              <Select value={pace ?? trip.pace} onValueChange={setPace}>
                <SelectTrigger id="regen-pace" className="h-10! w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PACES.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label} — {option.hint}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center justify-between gap-4 rounded-xl border px-4 py-3">
              <span>
                <span className="block text-sm font-semibold">Keep the days I edited</span>
                <span className="block text-xs text-muted-foreground">
                  {hasEdits ? `${trip.days.filter((day) => day.userModified).length} edited day(s) will be left untouched.` : "You have not edited any days yet."}
                </span>
              </span>
              <Switch checked={keepEdited} onCheckedChange={setKeepEdited} disabled={!hasEdits} aria-label="Keep the days I edited" />
            </label>
            {hasEdits && !keepEdited ? <p className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">Your edits on every day will be replaced. This cannot be undone.</p> : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" size="lg" className="h-10" onClick={() => setRegenOpen(false)}>
              Cancel
            </Button>
            <Button
              size="lg"
              className="h-10"
              onClick={() => {
                setRegenOpen(false);
                generate.mutate({ keepEdited: hasEdits ? keepEdited : false, pace: pace && pace !== trip.pace ? pace : undefined });
              }}
            >
              <RefreshCcw /> Regenerate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareDialog tripId={trip.id} open={shareOpen} onOpenChange={setShareOpen} existingToken={trip.share?.token} />
      <DeleteTripDialog trip={trip} open={deleteOpen} onOpenChange={setDeleteOpen} redirectTo="/trips" />
    </div>
  );
}
