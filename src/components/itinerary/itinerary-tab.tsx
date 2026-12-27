"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CloudSun, List, Loader2, Map as MapIcon, MapPinPlus, Plus, RefreshCcw, Route, Sparkles, Telescope, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, SourceNote } from "@/components/common/states";
import { ActivityCard, TravelLeg } from "@/components/itinerary/activity-card";
import { ActivityDialog, type ActivityDraft, type ActivityFormResult } from "@/components/itinerary/activity-dialog";
import { TripMap, type MapMarker } from "@/components/maps/trip-map";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { categoryStyle, MAP_FILTERS } from "@/constants/categories";
import { formatMoney } from "@/constants/currencies";
import { useTripAction } from "@/hooks/use-trip";
import { api, errorMessage, qs } from "@/lib/client/api";
import { formatDate, formatDistance, formatDuration } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ActivityDTO, DayDTO, PlaceResult, RouteResult, TravelMode, TripDTO } from "@/types";

const SLOT_LABEL = { MORNING: "Morning", AFTERNOON: "Afternoon", EVENING: "Evening" } as const;
const MODES: { value: TravelMode; label: string }[] = [
  { value: "driving", label: "Driving" },
  { value: "walking", label: "Walking" },
  { value: "cycling", label: "Cycling" },
  { value: "transit", label: "Public transport" },
];

interface TripResponse {
  trip: TripDTO;
  warnings?: string[];
}

export function ItineraryTab({ trip, onGenerate, generating }: { trip: TripDTO; onGenerate: () => void; generating: boolean }) {
  const readOnly = trip.readOnly;
  const [activeDayId, setActiveDayId] = useState<string>(trip.days[0]?.id ?? "all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ActivityDraft | null>(null);
  const [removing, setRemoving] = useState<ActivityDTO | null>(null);
  const [regenDay, setRegenDay] = useState<DayDTO | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [mode, setMode] = useState<TravelMode>("driving");
  const [showNearby, setShowNearby] = useState(false);
  const [pinMode, setPinMode] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");

  const activeDay = trip.days.find((day) => day.id === activeDayId) ?? null;
  const visibleDays = useMemo(() => (activeDay ? [activeDay] : trip.days), [activeDay, trip.days]);
  const dayDestination = (day: DayDTO | null) => trip.destinationList.find((destination) => destination.id === day?.destinationId) ?? trip.destinationList[0];
  const centre = dayDestination(activeDay);

  const add = useTripAction<ActivityFormResult & { place?: object }>(trip.id, (body) => api<TripResponse>("/api/itinerary/activities", { method: "POST", body }), { success: "Activity added" });
  const update = useTripAction<{ id: string; body: object }>(trip.id, ({ id, body }) => api<TripResponse>(`/api/itinerary/activities/${id}`, { method: "PATCH", body }), { success: "Activity updated" });
  const remove = useTripAction<string>(trip.id, (id) => api<TripResponse>(`/api/itinerary/activities/${id}`, { method: "DELETE" }), { success: "Activity removed" });
  const swap = useTripAction<string>(trip.id, (id) => api<TripResponse>(`/api/itinerary/activities/${id}/regenerate`, { method: "POST" }), { success: "Swapped for a different place" });
  const reorder = useTripAction<{ dayId: string; activityIds: string[] }>(trip.id, (day) => api<TripResponse>(`/api/trips/${trip.id}/reorder`, { method: "POST", body: { days: [day] } }));
  const regenerateDay = useTripAction<string>(trip.id, (dayId) => api<TripResponse>(`/api/itinerary/days/${dayId}/regenerate`, { method: "POST" }), { success: "Day regenerated. Your other days were not changed." });
  const optimize = useTripAction<string>(trip.id, (dayId) => api<TripResponse & { changed: boolean; savedSeconds: number | null }>(`/api/itinerary/days/${dayId}/optimize`, { method: "POST" }), {
    success: (response) => {
      const result = response as TripResponse & { changed: boolean; savedSeconds: number | null };
      if (!result.changed) return "This day is already in the shortest order.";
      return result.savedSeconds ? `Route optimised — about ${formatDuration(result.savedSeconds)} less travel.` : "Route optimised.";
    },
  });

  const busyActivityId = swap.isPending ? swap.variables : remove.isPending ? remove.variables : update.isPending ? update.variables?.id : null;

  // ───── Map data ─────
  const located = useMemo(
    () => visibleDays.flatMap((day) => day.activities.map((activity, index) => ({ activity, index, day }))).filter((entry) => entry.activity.latitude != null && entry.activity.longitude != null),
    [visibleDays],
  );

  const routePoints = useMemo(() => (activeDay ? located.map((entry) => ({ lat: entry.activity.latitude!, lng: entry.activity.longitude! })) : []), [activeDay, located]);
  const route = useQuery({
    queryKey: ["route", mode, routePoints],
    queryFn: () => api<RouteResult>("/api/routes", { method: "POST", body: { points: routePoints.slice(0, 25), mode } }),
    enabled: routePoints.length >= 2,
    staleTime: 30 * 60_000,
    retry: false,
  });

  const nearby = useQuery({
    queryKey: ["nearby", centre?.latitude, centre?.longitude],
    queryFn: () => api<{ places: PlaceResult[] }>(`/api/places/nearby?${qs({ lat: centre!.latitude, lng: centre!.longitude, group: "attractions", radius: 10_000 })}`),
    enabled: showNearby && Boolean(centre),
    staleTime: 30 * 60_000,
  });

  const usedNames = useMemo(() => new Set(trip.days.flatMap((day) => day.activities.map((activity) => activity.name.toLowerCase()))), [trip.days]);
  const nearbyPlaces = useMemo(() => (showNearby ? (nearby.data?.places ?? []).filter((place) => !usedNames.has(place.name.toLowerCase())).slice(0, 40) : []), [showNearby, nearby.data, usedNames]);

  const markers: MapMarker[] = useMemo(() => {
    const own = located
      .filter((entry) => !hidden.includes(categoryStyle(entry.activity.category).group))
      .map((entry) => ({
        id: entry.activity.id,
        lat: entry.activity.latitude!,
        lng: entry.activity.longitude!,
        title: entry.activity.name,
        category: entry.activity.category,
        subtitle: `Day ${entry.day.dayNumber}${entry.activity.startTime ? ` · ${entry.activity.startTime}` : ""}`,
        description: entry.activity.description ?? undefined,
        label: activeDay ? String(entry.index + 1) : undefined,
      }));
    const extra = nearbyPlaces.map((place) => ({
      id: `nearby:${place.provider}:${place.providerRef}`,
      lat: place.latitude,
      lng: place.longitude,
      title: place.name,
      category: "other",
      subtitle: `Nearby · ${categoryStyle(place.category).label}${place.distanceMeters != null ? ` · ${formatDistance(place.distanceMeters)} from centre` : ""}`,
      description: place.description,
    }));
    return [...own, ...extra];
  }, [located, hidden, nearbyPlaces, activeDay]);

  const addNearby = (markerId: string) => {
    const place = nearbyPlaces.find((entry) => `nearby:${entry.provider}:${entry.providerRef}` === markerId);
    const targetDay = activeDay ?? trip.days[0];
    if (!place || !targetDay) return;
    add.mutate({
      dayId: targetDay.id,
      name: place.name,
      category: place.category,
      description: place.description ?? null,
      startTime: null,
      endTime: null,
      durationMinutes: null,
      estimatedCost: null,
      latitude: place.latitude,
      longitude: place.longitude,
      address: place.address ?? null,
      place: { provider: place.provider, providerRef: place.providerRef, imageUrl: place.imageUrl ?? null, website: place.website ?? null, wikipediaUrl: place.wikipediaUrl ?? null, openingHours: place.openingHours ?? null },
    });
  };

  const selectActivity = (id: string) => {
    setSelectedId(id);
    if (id.startsWith("nearby:")) return;
    document.getElementById(`activity-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const move = (day: DayDTO, index: number, direction: -1 | 1) => {
    const ids = day.activities.map((activity) => activity.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate({ dayId: day.id, activityIds: ids });
  };

  const submitActivity = (result: ActivityFormResult, activityId?: string) => {
    const done = { onSuccess: () => setDraft(null) };
    if (activityId) update.mutate({ id: activityId, body: result }, done);
    else add.mutate(result, done);
  };

  if (!trip.days.length) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No itinerary yet"
        description={readOnly ? "This trip does not have an itinerary yet." : "Generate a day-by-day plan from real places around your destination. You can edit everything afterwards."}
        action={
          readOnly ? null : (
            <Button size="lg" className="h-10" onClick={onGenerate} disabled={generating}>
              {generating ? <Loader2 className="animate-spin" /> : <Sparkles />} {generating ? "Building your itinerary…" : "Generate itinerary"}
            </Button>
          )
        }
      />
    );
  }

  const mapPanel = (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-1.5 border-b p-2.5">
        {MAP_FILTERS.map((filter) => {
          const off = hidden.includes(filter.value);
          return (
            <button
              key={filter.value}
              type="button"
              aria-pressed={!off}
              onClick={() => setHidden((current) => (off ? current.filter((value) => value !== filter.value) : [...current, filter.value]))}
              className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", off ? "text-muted-foreground line-through" : "border-primary/30 bg-accent text-accent-foreground")}
            >
              {filter.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={showNearby}
          onClick={() => setShowNearby((value) => !value)}
          className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", showNearby ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
        >
          {nearby.isFetching ? <Loader2 className="size-3 animate-spin" /> : <Telescope className="size-3" />} Nearby attractions
        </button>
        {!readOnly ? (
          <button
            type="button"
            aria-pressed={pinMode}
            onClick={() => setPinMode((value) => !value)}
            className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", pinMode ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            <MapPinPlus className="size-3" /> {pinMode ? "Click the map to add a stop" : "Add from map"}
          </button>
        ) : null}
      </div>
      <TripMap
        className={cn("min-h-80 flex-1", pinMode && "[&_.leaflet-container]:cursor-crosshair")}
        markers={markers}
        routes={route.data && activeDay ? [{ id: "day", path: route.data.path }] : []}
        selectedId={selectedId}
        onSelect={selectActivity}
        allowLocate
        center={centre ? [centre.latitude, centre.longitude] : undefined}
        zoom={11}
        onMapClick={
          pinMode && !readOnly
            ? (lat, lng) => {
                setPinMode(false);
                setDraft({ dayId: (activeDay ?? trip.days[0]).id, location: { latitude: lat, longitude: lng, address: "Pinned on the map" } });
              }
            : undefined
        }
        renderPopupAction={(marker) =>
          marker.id.startsWith("nearby:") && !readOnly ? (
            <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" onClick={() => addNearby(marker.id)}>
              <Plus className="size-3" /> Add to Day {(activeDay ?? trip.days[0]).dayNumber}
            </button>
          ) : null
        }
      />
      <div className="space-y-2 border-t p-3">
        {activeDay ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <Route className="size-4 text-primary" />
              {routePoints.length < 2 ? (
                <span className="text-muted-foreground">Add two located stops to see a route.</span>
              ) : route.isLoading ? (
                <span className="text-muted-foreground">Calculating route…</span>
              ) : route.error ? (
                <span className="text-muted-foreground">{errorMessage(route.error)}</span>
              ) : route.data ? (
                <span>
                  <span className="font-semibold">{formatDistance(route.data.distanceMeters)}</span> · {formatDuration(route.data.durationSeconds)} total
                </span>
              ) : null}
            </div>
            <Select value={mode} onValueChange={(value) => setMode(value as TravelMode)}>
              <SelectTrigger size="sm" aria-label="Travel mode" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODES.map((entry) => (
                  <SelectItem key={entry.value} value={entry.value}>
                    {entry.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Showing every day. Pick a day to see its numbered route.</p>
        )}
        <SourceNote>
          {route.data ? `Route by ${route.data.provider}; times assume typical conditions. ` : ""}
          {showNearby && nearby.error ? "Nearby attractions could not be loaded. " : ""}
          Stops without a verified location are not shown on the map.
        </SourceNote>
      </div>
    </div>
  );

  return (
    <div>
      {/* Day picker */}
      <div className="-mx-4 mb-5 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Days">
        <button type="button" role="tab" aria-selected={!activeDay} onClick={() => setActiveDayId("all")} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors", !activeDay ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
          All days
        </button>
        {trip.days.map((day) => (
          <button
            key={day.id}
            type="button"
            role="tab"
            aria-selected={activeDayId === day.id}
            onClick={() => {
              setActiveDayId(day.id);
              setSelectedId(null);
            }}
            className={cn("shrink-0 rounded-full border px-4 py-2 text-left text-sm transition-colors", activeDayId === day.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            <span className="font-semibold">Day {day.dayNumber}</span>
            <span className={cn("ml-2 text-xs", activeDayId === day.id ? "text-primary-foreground/75" : "text-muted-foreground")}>{formatDate(day.date, { day: "numeric", month: "short" })}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 lg:hidden" role="tablist" aria-label="View">
        {(["list", "map"] as const).map((view) => (
          <button key={view} type="button" role="tab" aria-selected={mobileView === view} onClick={() => setMobileView(view)} className={cn("inline-flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium", mobileView === view ? "bg-background shadow-sm" : "text-muted-foreground")}>
            {view === "list" ? <List className="size-4" /> : <MapIcon className="size-4" />} {view === "list" ? "Timeline" : "Map"}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        {/* Timeline */}
        <div className={cn("space-y-8", mobileView === "map" && "hidden lg:block")}>
          {visibleDays.map((day) => {
            const destination = dayDestination(day);
            const dayBusy = (regenerateDay.isPending && regenerateDay.variables === day.id) || (optimize.isPending && optimize.variables === day.id);
            return (
              <section key={day.id} aria-labelledby={`day-${day.id}`}>
                <header className="mb-4">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-3.5" /> Day {day.dayNumber} · {formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })}
                    </span>
                    {destination ? <span>{destination.name}</span> : null}
                    {day.userModified ? <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">Edited by you</span> : null}
                  </p>
                  <h3 id={`day-${day.id}`} className="mt-1 text-2xl font-semibold">
                    {day.title}
                  </h3>
                  {day.summary ? <p className="mt-1 text-sm text-muted-foreground">{day.summary}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                    {day.estimatedCost != null && day.estimatedCost > 0 ? (
                      <span className="inline-flex items-center gap-1.5" title="Sum of rough estimates — not confirmed prices">
                        <Wallet className="size-3.5" /> ≈ {formatMoney(day.estimatedCost, trip.currency)} estimated
                      </span>
                    ) : null}
                    {day.weatherNote ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CloudSun className="size-3.5" /> {day.weatherNote}
                      </span>
                    ) : null}
                  </div>
                  {!readOnly ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setDraft({ dayId: day.id })}>
                        <Plus /> Add activity
                      </Button>
                      <Button variant="outline" size="sm" disabled={dayBusy || day.activities.filter((activity) => activity.latitude != null).length < 3} onClick={() => optimize.mutate(day.id)}>
                        {optimize.isPending && optimize.variables === day.id ? <Loader2 className="animate-spin" /> : <Route />} Optimise route
                      </Button>
                      <Button variant="outline" size="sm" disabled={dayBusy} onClick={() => setRegenDay(day)}>
                        {regenerateDay.isPending && regenerateDay.variables === day.id ? <Loader2 className="animate-spin" /> : <RefreshCcw />} Regenerate day
                      </Button>
                    </div>
                  ) : null}
                </header>

                {day.activities.length ? (
                  <ol className={cn("space-y-0", dayBusy && "pointer-events-none opacity-60")}>
                    {day.activities.map((activity, index) => {
                      const newSlot = index === 0 || day.activities[index - 1].timeSlot !== activity.timeSlot;
                      return (
                        <li key={activity.id}>
                          {newSlot ? <p className={cn("mb-2 text-xs font-semibold tracking-[0.12em] text-primary uppercase", index > 0 && "mt-5")}>{SLOT_LABEL[activity.timeSlot]}</p> : null}
                          {!newSlot || index > 0 ? <TravelLeg activity={activity} /> : null}
                          <ActivityCard
                            activity={activity}
                            index={index}
                            total={day.activities.length}
                            selected={selectedId === activity.id}
                            readOnly={readOnly}
                            busy={busyActivityId === activity.id}
                            currency={trip.currency}
                            actions={{
                              onSelect: () => {
                                setSelectedId(activity.id);
                                setActiveDayId(day.id);
                                setMobileView("map");
                              },
                              onEdit: () => setDraft({ dayId: day.id, activity }),
                              onSwap: () => swap.mutate(activity.id),
                              onRemove: () => setRemoving(activity),
                              onMove: (direction) => move(day, index, direction),
                            }}
                          />
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="rounded-2xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">Nothing planned for this day yet.</p>
                )}
              </section>
            );
          })}
        </div>

        {/* Map */}
        <aside className={cn("lg:sticky lg:top-20 lg:h-[calc(100dvh-6.5rem)]", mobileView === "list" ? "hidden lg:block" : "h-[70dvh]")} aria-label="Map">
          {mapPanel}
        </aside>
      </div>

      <ActivityDialog draft={draft} days={trip.days} currency={trip.currency} pending={add.isPending || update.isPending} onClose={() => setDraft(null)} onSubmit={submitActivity} />

      <AlertDialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this activity?</AlertDialogTitle>
            <AlertDialogDescription>“{removing?.name}” will be removed from the day. Travel times for the remaining stops are recalculated.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (removing) remove.mutate(removing.id);
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(regenDay)} onOpenChange={(open) => !open && setRegenDay(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate Day {regenDay?.dayNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces every activity on Day {regenDay?.dayNumber}
              {regenDay?.userModified ? ", including the changes you made to it" : ""}. All other days stay exactly as they are, and places already used on them will not be repeated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (regenDay) regenerateDay.mutate(regenDay.id);
                setRegenDay(null);
              }}
            >
              Regenerate day
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
