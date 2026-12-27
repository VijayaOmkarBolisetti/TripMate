"use client";

import { useQuery } from "@tanstack/react-query";
import { Accessibility, Gem, SearchX, Ticket } from "lucide-react";
import { useState } from "react";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { Chip, ExternalLinkButton, ListSkeleton, Notice, PlaceCard, PlaceGate, PlaceListMap, SavePlaceButton, SearchPanel, SelectField, usePlaceParam } from "@/components/explore/shared";
import { Badge } from "@/components/ui/badge";
import { categoryStyle } from "@/constants/categories";
import { api, errorMessage, qs } from "@/lib/client/api";
import { formatDistance } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { GeoResult, PlaceResult } from "@/types";

interface GemsResponse {
  lesserKnown: PlaceResult[];
  popular: PlaceResult[];
  radiusMeters: number;
  source: string;
}

const RADII = ["10", "30", "50"];
const CATEGORIES = ["beach", "waterfall", "viewpoint", "temple", "market", "nature", "trail", "village", "attraction"];

function wheelchairLabel(value: string): string {
  if (value === "yes") return "Wheelchair accessible (per OpenStreetMap)";
  if (value === "limited") return "Limited wheelchair access (per OpenStreetMap)";
  if (value === "no") return "Not wheelchair accessible (per OpenStreetMap)";
  return `Wheelchair access: ${value} (per OpenStreetMap)`;
}

export function HiddenGemsView() {
  const selection = usePlaceParam();
  const [radiusKm, setRadiusKm] = useState("30");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Hidden gems" description="Find lesser-known beaches, viewpoints, trails and villages around a destination — real mapped places, with the reason for each label shown." />
      <SearchPanel className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end">
        <DestinationSearch size="lg" keepValue value={selection.place?.displayName ?? ""} onSelect={selection.select} onClear={selection.clear} placeholder="Where do you want to explore?" />
        <SelectField label="Search radius" value={radiusKm} onChange={setRadiusKm} options={RADII.map((km) => ({ value: km, label: `Within ${km} km` }))} />
      </SearchPanel>
      <PlaceGate selection={selection} icon={Gem} title="Pick a destination to explore" description="Search for a city, region or landmark above, or start with one of these.">
        {(place) => <GemResults place={place} radiusKm={Number(radiusKm)} />}
      </PlaceGate>
    </div>
  );
}

function GemResults({ place, radiusKm }: { place: GeoResult; radiusKm: number }) {
  const [tab, setTab] = useState<"lesserKnown" | "popular">("lesserKnown");
  const [category, setCategory] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["gems", place.latitude, place.longitude, radiusKm],
    queryFn: () => api<GemsResponse>(`/api/destinations/gems?${qs({ lat: place.latitude, lng: place.longitude, radius: radiusKm * 1000 })}`),
    staleTime: 10 * 60_000,
  });

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState title="Could not load places" message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  const data = query.data;
  const pool = data[tab];
  const items = category ? pool.filter((item) => item.category === category) : pool;
  const tabs = [
    { key: "lesserKnown" as const, label: "Lesser-known", count: data.lesserKnown.length },
    { key: "popular" as const, label: "Well-known", count: data.popular.length },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-full border bg-muted p-0.5" role="tablist" aria-label="Popularity">
          {tabs.map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={tab === option.key}
              onClick={() => setTab(option.key)}
              className={cn("inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition", tab === option.key ? "bg-background shadow-xs" : "text-muted-foreground hover:text-foreground")}
            >
              {option.label}
              <span className="text-xs text-muted-foreground tabular-nums">{option.count}</span>
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Within {formatDistance(data.radiusMeters)} of {place.name}
        </p>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Filter by category">
        <Chip active={category === null} onClick={() => setCategory(null)}>
          All
        </Chip>
        {CATEGORIES.map((key) => {
          const style = categoryStyle(key);
          const count = pool.filter((item) => item.category === key).length;
          return (
            <Chip key={key} active={category === key} disabled={!count && category !== key} onClick={() => setCategory(category === key ? null : key)}>
              <style.icon className="size-3.5" />
              {style.label}
              <span className="text-xs tabular-nums opacity-70">{count}</span>
            </Chip>
          );
        })}
      </div>

      <Notice>
        {tab === "lesserKnown"
          ? "“Lesser-known” is an estimate based on public map data, not a guarantee that a place is quiet. "
          : "These places are well documented, so expect more visitors. "}
        General advice for remote spots: check local conditions and access before you go, travel in daylight, and expect patchy phone coverage. This is not place-specific safety information.
      </Notice>

      <PlaceListMap
        items={items}
        origin={place}
        markerSubtitle={(item) => (item.popularity === "lesser_known" ? "Lesser-known" : item.popularity === "popular" ? "Well-known" : undefined)}
        empty={
          <EmptyState
            icon={SearchX}
            title={category ? `No ${categoryStyle(category).label.toLowerCase()} places in this list` : tab === "lesserKnown" ? "No lesser-known places found here" : "No well-known places found here"}
            description={category ? "Try another category or clear the filter." : "Try a larger search radius, the other tab, or a nearby town."}
          />
        }
        renderCard={(item, state) => (
          <PlaceCard
            place={item}
            {...state}
            distanceLabel={`from ${place.name}`}
            badges={
              item.popularity === "lesser_known" ? (
                <Badge className="bg-brand-soft text-accent-foreground">Lesser-known</Badge>
              ) : item.popularity === "popular" ? (
                <Badge variant="secondary">Well-known</Badge>
              ) : null
            }
            actions={
              <>
                <ExternalLinkButton href={item.mapsUrl}>Open in Google Maps</ExternalLinkButton>
                {item.wikipediaUrl ? (
                  <ExternalLinkButton href={item.wikipediaUrl} variant="ghost">
                    Wikipedia
                  </ExternalLinkButton>
                ) : null}
                <SavePlaceButton place={item} />
              </>
            }
          >
            {item.popularityBasis ? <p className="text-xs text-muted-foreground">Why this label: {item.popularityBasis}</p> : null}
            {item.description ? <p className="line-clamp-3 text-foreground/85">{item.description}</p> : null}
            {item.fee ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Ticket className="mt-0.5 size-3.5 shrink-0" />
                {item.fee}
              </p>
            ) : null}
            {item.wheelchair ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Accessibility className="mt-0.5 size-3.5 shrink-0" />
                {wheelchairLabel(item.wheelchair)}
              </p>
            ) : null}
          </PlaceCard>
        )}
      />

      <SourceNote>
        Places from {data.source}. Entry fees and accessibility are shown only where the source lists them. Best visiting season is not available in this data.
      </SourceNote>
    </div>
  );
}
