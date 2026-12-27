"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BedDouble, SearchX, Star } from "lucide-react";
import { useState } from "react";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { Chip, DateField, ExternalLinkButton, ListSkeleton, Notice, PlaceCard, PlaceGate, PlaceListMap, SearchPanel, SelectField, usePlaceParam } from "@/components/explore/shared";
import { Badge } from "@/components/ui/badge";
import { api, errorMessage, qs } from "@/lib/client/api";
import { addDays, localISODate } from "@/lib/dates";
import type { GeoResult, PlaceResult } from "@/types";

type Hotel = PlaceResult & { bookingLinks: { name: string; url: string }[] };

interface HotelsResponse {
  hotels: Hotel[];
  pricing: "unavailable";
  source: string;
}

interface StayDetails {
  checkIn?: string;
  checkOut?: string;
  guests: number;
  rooms: number;
  maxKm: number;
}

const numberOptions = (max: number, noun: string) => Array.from({ length: max }, (_, index) => ({ value: String(index + 1), label: `${index + 1} ${noun}${index ? "s" : ""}` }));
const DISTANCES = ["2", "5", "10", "20", "40"].map((km) => ({ value: km, label: `Within ${km} km` }));
const STAR_OPTIONS = [
  { value: "0", label: "Any" },
  { value: "3", label: "3 stars and up" },
  { value: "4", label: "4 stars and up" },
  { value: "5", label: "5 stars" },
];

export function HotelsView() {
  const selection = usePlaceParam();
  const [today] = useState(() => localISODate(new Date()));
  const [stay, setStay] = useState<StayDetails>({ guests: 2, rooms: 1, maxKm: 10 });
  const update = (patch: Partial<StayDetails>) => setStay((current) => ({ ...current, ...patch }));
  const oneDateOnly = Boolean(stay.checkIn) !== Boolean(stay.checkOut);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Places to stay" description="Browse hotels, hostels and guest houses on the map, then check rates on the booking site you prefer." />
      <SearchPanel className="space-y-4">
        <DestinationSearch size="lg" keepValue value={selection.place?.displayName ?? ""} onSelect={selection.select} onClear={selection.clear} placeholder="Where are you staying?" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <DateField
            label="Check-in"
            value={stay.checkIn}
            min={today}
            placeholder="Add date"
            onChange={(checkIn) => update({ checkIn, checkOut: checkIn && stay.checkOut && stay.checkOut <= checkIn ? undefined : stay.checkOut })}
          />
          <DateField label="Check-out" value={stay.checkOut} min={addDays(stay.checkIn ?? today, 1)} placeholder="Add date" onChange={(checkOut) => update({ checkOut })} />
          <SelectField label="Guests" value={String(stay.guests)} onChange={(value) => update({ guests: Number(value) })} options={numberOptions(12, "guest")} />
          <SelectField label="Rooms" value={String(stay.rooms)} onChange={(value) => update({ rooms: Number(value) })} options={numberOptions(6, "room")} />
          <SelectField label="Distance from centre" value={String(stay.maxKm)} onChange={(value) => update({ maxKm: Number(value) })} options={DISTANCES} className="col-span-2 lg:col-span-1" />
        </div>
        {oneDateOnly ? <p className="text-xs text-muted-foreground">Add both dates to carry them into the booking links.</p> : null}
      </SearchPanel>
      <PlaceGate selection={selection} icon={BedDouble} title="Choose where you are staying" description="Search for a destination above, or start with one of these.">
        {(place) => <HotelResults place={place} stay={stay} />}
      </PlaceGate>
    </div>
  );
}

function HotelResults({ place, stay }: { place: GeoResult; stay: StayDetails }) {
  const [type, setType] = useState("all");
  const [minStars, setMinStars] = useState("0");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [sort, setSort] = useState("distance");
  const dates = stay.checkIn && stay.checkOut ? { checkIn: stay.checkIn, checkOut: stay.checkOut } : {};

  const query = useQuery({
    queryKey: ["hotels", place.latitude, place.longitude, place.name, stay.maxKm, dates.checkIn, dates.checkOut, stay.guests, stay.rooms],
    queryFn: () =>
      api<HotelsResponse>(`/api/hotels?${qs({ lat: place.latitude, lng: place.longitude, radius: stay.maxKm * 1000, destination: place.name, ...dates, guests: stay.guests, rooms: stay.rooms })}`),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
  });

  const notice = (
    <Notice title="Live prices and availability are not available">
      No booking provider is connected, so we cannot show room rates or availability. Use the booking links on each stay to check them on external sites.
    </Notice>
  );

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState title="Could not load places to stay" message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  const hotels = query.data.hotels;
  const types = [...new Set(hotels.map((hotel) => hotel.accommodationType).filter((value): value is string => Boolean(value)))].sort();
  const amenityOptions = [...new Set(hotels.flatMap((hotel) => hotel.amenities ?? []))].sort();
  const withStars = hotels.filter((hotel) => hotel.stars != null).length;
  const starFloor = Number(minStars);

  const filtered = hotels
    .filter((hotel) => type === "all" || hotel.accommodationType === type)
    .filter((hotel) => !starFloor || (hotel.stars != null && hotel.stars >= starFloor))
    .filter((hotel) => amenities.every((amenity) => hotel.amenities?.includes(amenity)));
  const byDistance = (a: Hotel, b: Hotel) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
  const items = [...filtered].sort(sort === "stars" ? (a, b) => (b.stars ?? -1) - (a.stars ?? -1) || byDistance(a, b) : byDistance);
  const filtersActive = type !== "all" || starFloor > 0 || amenities.length > 0;

  if (!hotels.length) {
    return (
      <div className="space-y-4">
        {notice}
        <EmptyState icon={SearchX} title={`No places to stay found within ${stay.maxKm} km of ${place.name}`} description="Try a larger distance or a nearby town. Coverage depends on what has been mapped in OpenStreetMap." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notice}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-w-2xl">
        <SelectField label="Type" value={type} onChange={setType} options={[{ value: "all", label: "All types" }, ...types.map((value) => ({ value, label: value }))]} />
        <SelectField label="Minimum star rating" value={minStars} onChange={setMinStars} options={STAR_OPTIONS} />
        <SelectField
          label="Sort by"
          value={sort}
          onChange={setSort}
          options={[
            { value: "distance", label: "Distance from centre" },
            { value: "stars", label: "Star rating" },
          ]}
          className="col-span-2 sm:col-span-1"
        />
      </div>
      {amenityOptions.length ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Filter by amenity">
          {amenityOptions.map((amenity) => (
            <Chip key={amenity} active={amenities.includes(amenity)} onClick={() => setAmenities((current) => (current.includes(amenity) ? current.filter((value) => value !== amenity) : [...current, amenity]))}>
              {amenity}
            </Chip>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {items.length} of {hotels.length} stays shown{query.isPlaceholderData ? " · updating…" : ""}. Only {withStars} of {hotels.length} list a star rating, and many list no amenities — the star and amenity filters hide stays without that information.
      </p>

      <PlaceListMap
        items={items}
        origin={place}
        markerSubtitle={(hotel) => hotel.accommodationType}
        empty={
          <EmptyState
            icon={SearchX}
            title="No stays match these filters"
            description={filtersActive ? "Stays without a listed star rating or amenities are hidden by those filters. Try relaxing them." : "Try a larger distance."}
          />
        }
        renderCard={(hotel, state) => (
          <PlaceCard
            place={hotel}
            {...state}
            distanceLabel="from centre"
            badges={
              <>
                {hotel.accommodationType ? <Badge variant="secondary">{hotel.accommodationType}</Badge> : null}
                {hotel.stars != null ? (
                  <Badge variant="outline">
                    <Star className="fill-current text-warning" />
                    {hotel.stars}-star (per {hotel.provider === "google" ? "Google" : "OpenStreetMap"})
                  </Badge>
                ) : null}
                {hotel.rating != null ? (
                  <Badge variant="outline">
                    Rated {hotel.rating}
                    {hotel.ratingCount != null ? ` (${hotel.ratingCount.toLocaleString("en")})` : ""}
                  </Badge>
                ) : null}
              </>
            }
            actions={
              <>
                {hotel.bookingLinks.map((link) => (
                  <ExternalLinkButton key={link.name} href={link.url} variant={link.name === "Booking.com" ? "default" : "outline"}>
                    {link.name === "Hotel website" ? link.name : `Check on ${link.name}`}
                  </ExternalLinkButton>
                ))}
                <ExternalLinkButton href={hotel.mapsUrl} variant="ghost">
                  Map
                </ExternalLinkButton>
              </>
            }
          >
            {hotel.amenities?.length ? <p className="text-xs text-muted-foreground">{hotel.amenities.join(" · ")}</p> : null}
            <p className="text-xs text-muted-foreground">Price: not available — check the booking links.</p>
          </PlaceCard>
        )}
      />

      <SourceNote>
        Stays from {query.data.source}. Booking links open a search on the external site{dates.checkIn ? " with your dates" : ""}; TripMate does not take bookings or receive prices.
      </SourceNote>
    </div>
  );
}
