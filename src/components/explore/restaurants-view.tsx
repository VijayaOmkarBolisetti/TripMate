"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock, Globe, Loader2, LocateFixed, Phone, SearchX, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { Chip, ExternalLinkButton, ListSkeleton, Notice, PlaceCard, PlaceGate, PlaceListMap, SearchPanel, SelectField, usePlaceParam } from "@/components/explore/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, errorMessage, qs } from "@/lib/client/api";
import type { PlaceResult } from "@/types";

interface RestaurantsResponse {
  restaurants: PlaceResult[];
  source: string;
}

interface Origin {
  name: string;
  latitude: number;
  longitude: number;
}

const QUICK_FILTERS: { key: string; label: string; match: (place: PlaceResult) => boolean }[] = [
  ...["vegetarian", "vegan", "halal", "jain"].map((diet) => ({
    key: diet,
    label: diet[0].toUpperCase() + diet.slice(1),
    match: (place: PlaceResult) => Boolean(place.dietary?.some((tag) => tag === diet || tag === `${diet}_only`) || place.cuisine?.some((cuisine) => cuisine.toLowerCase().includes(diet))),
  })),
  { key: "street_food", label: "Street food", match: (place) => place.category === "street_food" },
  { key: "cafe", label: "Cafés", match: (place) => place.category === "cafe" },
];

const DIET_LABELS: Record<string, string> = {
  vegetarian: "Vegetarian options",
  vegetarian_only: "Vegetarian only",
  vegan: "Vegan options",
  vegan_only: "Vegan only",
  halal: "Halal",
  jain: "Jain",
  kosher: "Kosher",
  gluten_free: "Gluten-free options",
};

const RADII = [
  { value: "1", label: "Within 1 km" },
  { value: "2", label: "Within 2 km" },
  { value: "4", label: "Within 4 km" },
  { value: "10", label: "Within 10 km" },
];

const titleCase = (value: string) => value.replace(/\b\w/g, (letter) => letter.toUpperCase());

export function RestaurantsView() {
  const selection = usePlaceParam();
  const [located, setLocated] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(false);
  const [radiusKm, setRadiusKm] = useState("4");

  // The browser asks for location permission only when this button is pressed.
  const locateMe = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Your browser does not support location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocated({ name: "your location", latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocating(false);
        if (selection.name) selection.clear();
      },
      () => {
        toast.error("Location permission was not granted.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Food and restaurants" description="Restaurants, cafés and street food around a destination or right where you are, with dietary tags where they are known." />
      <SearchPanel className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end">
          <DestinationSearch
            size="lg"
            keepValue
            value={located ? "" : (selection.place?.displayName ?? "")}
            onSelect={(place) => {
              setLocated(null);
              selection.select(place);
            }}
            onClear={selection.clear}
            placeholder="Where do you want to eat?"
          />
          <SelectField label="Search radius" value={radiusKm} onChange={setRadiusKm} options={RADII} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="lg" onClick={locateMe} disabled={locating}>
            {locating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
            Use my location
          </Button>
          {located ? (
            <p className="text-sm text-muted-foreground">
              Showing places near your location.{" "}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setLocated(null)}>
                Clear
              </button>
            </p>
          ) : null}
        </div>
      </SearchPanel>
      {located ? (
        <RestaurantResults origin={located} radiusKm={Number(radiusKm)} />
      ) : (
        <PlaceGate
          selection={{
            ...selection,
            suggest: (name) => {
              setLocated(null);
              selection.suggest(name);
            },
          }}
          icon={UtensilsCrossed}
          title="Choose where to eat"
          description="Search for a destination above, use your location, or start with one of these."
        >
          {(place) => <RestaurantResults origin={place} radiusKm={Number(radiusKm)} />}
        </PlaceGate>
      )}
    </div>
  );
}

function RestaurantResults({ origin, radiusKm }: { origin: Origin; radiusKm: number }) {
  const [quick, setQuick] = useState<string[]>([]);
  const [cuisine, setCuisine] = useState("all");
  const query = useQuery({
    queryKey: ["restaurants", origin.latitude, origin.longitude, radiusKm],
    queryFn: () => api<RestaurantsResponse>(`/api/restaurants?${qs({ lat: origin.latitude, lng: origin.longitude, radius: radiusKm * 1000 })}`),
    staleTime: 10 * 60_000,
  });

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState title="Could not load restaurants" message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  const restaurants = query.data.restaurants;
  if (!restaurants.length) {
    return <EmptyState icon={SearchX} title={`No places to eat found within ${radiusKm} km of ${origin.name}`} description="Try a larger radius or a nearby town. Coverage depends on what has been mapped." />;
  }

  const cuisineCounts = new Map<string, number>();
  for (const place of restaurants) for (const name of place.cuisine ?? []) cuisineCounts.set(name.toLowerCase(), (cuisineCounts.get(name.toLowerCase()) ?? 0) + 1);
  const cuisines = [...cuisineCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
  const activeFilters = QUICK_FILTERS.filter((filter) => quick.includes(filter.key));
  const items = restaurants
    .filter((place) => activeFilters.every((filter) => filter.match(place)))
    .filter((place) => cuisine === "all" || place.cuisine?.some((name) => name.toLowerCase() === cuisine));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Quick filters">
          {QUICK_FILTERS.map((filter) => (
            <Chip key={filter.key} active={quick.includes(filter.key)} onClick={() => setQuick((current) => (current.includes(filter.key) ? current.filter((key) => key !== filter.key) : [...current, filter.key]))}>
              {filter.label}
            </Chip>
          ))}
        </div>
        {cuisines.length ? (
          <SelectField
            label="Cuisine"
            value={cuisine}
            onChange={setCuisine}
            options={[{ value: "all", label: "All cuisines" }, ...cuisines.map(([name, count]) => ({ value: name, label: `${titleCase(name)} (${count})` }))]}
            className="w-full sm:w-60"
          />
        ) : null}
      </div>

      <Notice>
        Dietary and cuisine tags come from {query.data.source} and are incomplete — a place without a tag may still serve that food, and tags can be out of date. Please confirm with the restaurant.
      </Notice>

      <p className="text-xs text-muted-foreground">
        {items.length} of {restaurants.length} places shown, near {origin.name}.
      </p>

      <PlaceListMap
        items={items}
        origin={origin}
        markerSubtitle={(place) => place.cuisine?.map(titleCase).join(", ")}
        empty={<EmptyState icon={SearchX} title="No places match these filters" description="Places without a dietary or cuisine tag are hidden by these filters. Try removing one." />}
        renderCard={(place, state) => (
          <PlaceCard
            place={place}
            {...state}
            distanceLabel="away"
            badges={
              place.dietary?.length || place.rating != null || place.priceLevel ? (
                <>
                  {place.dietary?.map((tag) => (
                    <Badge key={tag} className="bg-success/10 text-success">
                      {DIET_LABELS[tag] ?? titleCase(tag.replace(/_/g, " "))}
                    </Badge>
                  ))}
                  {place.rating != null ? (
                    <Badge variant="outline">
                      Rated {place.rating}
                      {place.ratingCount != null ? ` (${place.ratingCount.toLocaleString("en")})` : ""}
                    </Badge>
                  ) : null}
                  {place.priceLevel ? <Badge variant="outline">Price level: {place.priceLevel}</Badge> : null}
                </>
              ) : null
            }
            actions={
              <>
                <ExternalLinkButton href={place.mapsUrl}>Open in Google Maps</ExternalLinkButton>
                {place.website ? (
                  <Button asChild variant="ghost">
                    <a href={place.website} target="_blank" rel="noreferrer">
                      <Globe />
                      Website
                    </a>
                  </Button>
                ) : null}
                {place.phone ? (
                  <Button asChild variant="ghost">
                    <a href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}>
                      <Phone />
                      {place.phone}
                    </a>
                  </Button>
                ) : null}
              </>
            }
          >
            {place.cuisine?.length ? <p className="text-foreground/85">{place.cuisine.map(titleCase).join(" · ")}</p> : null}
            {place.openingHours ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Clock className="mt-0.5 size-3.5 shrink-0" />
                <span className="min-w-0 break-words">
                  <span className="font-medium">{place.provider === "osm" ? "Hours (OSM)" : "Hours"}:</span> {place.openingHours}
                </span>
              </p>
            ) : null}
          </PlaceCard>
        )}
      />

      <SourceNote>Places from {query.data.source}. Ratings and price levels are shown only when the source provides them; opening hours are shown exactly as recorded.</SourceNote>
    </div>
  );
}
