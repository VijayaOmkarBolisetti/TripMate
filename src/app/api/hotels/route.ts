import { z } from "zod";
import { enforceRateLimit, latSchema, lngSchema, parseQuery, route } from "@/lib/api";
import { ISO_DATE } from "@/lib/dates";
import { nearbyPlaces } from "@/services/places";

const querySchema = z.object({
  lat: latSchema,
  lng: lngSchema,
  radius: z.coerce.number().min(1000).max(40_000).default(8000),
  destination: z.string().trim().max(160).default(""),
  checkIn: z.string().regex(ISO_DATE).optional(),
  checkOut: z.string().regex(ISO_DATE).optional(),
  guests: z.coerce.number().int().min(1).max(30).default(2),
  rooms: z.coerce.number().int().min(1).max(10).default(1),
});

/**
 * Hotel discovery from the places provider. No booking provider is connected, so there are no
 * prices or availability — each hotel gets deep links to external booking searches instead.
 */
export const GET = route(async (request) => {
  enforceRateLimit(request, "hotels", 30);
  const { lat, lng, radius, destination, checkIn, checkOut, guests, rooms } = parseQuery(request, querySchema);
  const places = await nearbyPlaces("hotels", lat, lng, radius, 150);
  const hotels = places.slice(0, 100).map((place) => {
    const query = encodeURIComponent(`${place.name}${destination ? ` ${destination}` : ""}`);
    const dates = checkIn && checkOut ? `&checkin=${checkIn}&checkout=${checkOut}` : "";
    return {
      ...place,
      bookingLinks: [
        { name: "Booking.com", url: `https://www.booking.com/searchresults.html?ss=${query}${dates}&group_adults=${guests}&no_rooms=${rooms}` },
        { name: "Google Hotels", url: `https://www.google.com/travel/search?q=${query}` },
        ...(place.website ? [{ name: "Hotel website", url: place.website }] : []),
      ],
    };
  });
  return { hotels, pricing: "unavailable" as const, source: places[0]?.provider === "google" ? "Google Places" : "OpenStreetMap" };
});
