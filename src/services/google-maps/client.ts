import "server-only";
import { cached, fetchJson } from "@/lib/http";
import { env } from "@/lib/env";
import { haversine, mapsSearchUrl } from "@/lib/geo";
import type { GeoResult, PlaceCategory, PlaceResult, RouteResult, TravelMode } from "@/types";

// Optional Google Maps Platform integration (Places API (New) + Routes API).
// Only used when GOOGLE_MAPS_SERVER_API_KEY is set; otherwise the OpenStreetMap stack is used.

interface GooglePlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  types?: string[];
  primaryType?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  websiteUri?: string;
  internationalPhoneNumber?: string;
  googleMapsUri?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  editorialSummary?: { text: string };
  addressComponents?: { shortText: string; longText: string; types: string[] }[];
}

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.types",
  "places.primaryType",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.websiteUri",
  "places.internationalPhoneNumber",
  "places.googleMapsUri",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.editorialSummary",
  "places.addressComponents",
].join(",");

const PRICE_LABEL: Record<string, string> = {
  PRICE_LEVEL_FREE: "Free",
  PRICE_LEVEL_INEXPENSIVE: "Inexpensive",
  PRICE_LEVEL_MODERATE: "Moderate",
  PRICE_LEVEL_EXPENSIVE: "Expensive",
  PRICE_LEVEL_VERY_EXPENSIVE: "Very expensive",
};

function key(): string {
  const value = env.googleMapsServerKey;
  if (!value) throw new Error("GOOGLE_MAPS_SERVER_API_KEY is not set");
  return value;
}

function categorize(types: string[] = []): PlaceCategory {
  const has = (...names: string[]) => names.some((name) => types.includes(name));
  if (has("lodging", "hotel", "hostel", "resort_hotel", "guest_house")) return "hotel";
  if (has("cafe", "coffee_shop")) return "cafe";
  if (has("restaurant", "food", "meal_takeaway")) return "restaurant";
  if (has("museum", "art_gallery")) return "museum";
  if (has("beach")) return "beach";
  if (has("hindu_temple", "church", "mosque", "synagogue", "place_of_worship")) return "temple";
  if (has("market", "shopping_mall")) return "market";
  if (has("park", "national_park", "hiking_area", "garden")) return "nature";
  return "attraction";
}

function toPlace(place: GooglePlace, origin?: { lat: number; lng: number }): PlaceResult | null {
  const name = place.displayName?.text;
  if (!name || !place.location) return null;
  const { latitude, longitude } = place.location;
  const popular = (place.userRatingCount ?? 0) >= 500;
  return {
    provider: "google",
    providerRef: place.id,
    name,
    category: categorize(place.types),
    latitude,
    longitude,
    address: place.formattedAddress,
    description: place.editorialSummary?.text,
    website: place.websiteUri,
    phone: place.internationalPhoneNumber,
    openingHours: place.regularOpeningHours?.weekdayDescriptions?.join("; "),
    rating: place.rating,
    ratingCount: place.userRatingCount,
    priceLevel: place.priceLevel ? PRICE_LABEL[place.priceLevel] : undefined,
    popularity: place.userRatingCount == null ? "unknown" : popular ? "popular" : "lesser_known",
    popularityBasis: place.userRatingCount == null ? undefined : `${place.userRatingCount.toLocaleString("en")} Google ratings.`,
    distanceMeters: origin ? Math.round(haversine(origin.lat, origin.lng, latitude, longitude)) : undefined,
    mapsUrl: place.googleMapsUri ?? mapsSearchUrl(name, latitude, longitude),
  };
}

async function placesPost(path: string, body: object): Promise<GooglePlace[]> {
  const data = await fetchJson<{ places?: GooglePlace[] }>(`https://places.googleapis.com/v1/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key(), "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify(body),
    timeoutMs: 10_000,
    provider: "Google Places",
  });
  return data.places ?? [];
}

export async function googleTextSearch(query: string, bias?: { lat: number; lng: number }, limit = 8): Promise<PlaceResult[]> {
  const cacheKey = `g:text:${query.toLowerCase()}:${bias ? `${bias.lat.toFixed(2)},${bias.lng.toFixed(2)}` : ""}:${limit}`;
  return cached(cacheKey, 12 * 3_600_000, async () => {
    const places = await placesPost("places:searchText", {
      textQuery: query,
      pageSize: limit,
      ...(bias ? { locationBias: { circle: { center: { latitude: bias.lat, longitude: bias.lng }, radius: 50_000 } } } : {}),
    });
    return places.map((place) => toPlace(place, bias)).filter((place): place is PlaceResult => place !== null);
  });
}

const NEARBY_TYPES: Record<string, string[]> = {
  attractions: ["tourist_attraction", "museum", "park", "historical_landmark"],
  restaurants: ["restaurant", "cafe"],
  hotels: ["lodging"],
  gems: ["tourist_attraction", "hiking_area", "park", "market"],
};

export async function googleNearby(group: string, lat: number, lng: number, radiusMeters: number): Promise<PlaceResult[]> {
  const cacheKey = `g:near:${group}:${lat.toFixed(2)},${lng.toFixed(2)}:${Math.round(radiusMeters / 500)}`;
  return cached(cacheKey, 12 * 3_600_000, async () => {
    const places = await placesPost("places:searchNearby", {
      includedTypes: NEARBY_TYPES[group] ?? NEARBY_TYPES.attractions,
      maxResultCount: 20,
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: Math.min(50_000, radiusMeters) } },
    });
    return places
      .map((place) => toPlace(place, { lat, lng }))
      .filter((place): place is PlaceResult => place !== null)
      .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  });
}

export async function googleGeoSearch(query: string, limit = 7): Promise<GeoResult[]> {
  return cached(`g:geo:${query.toLowerCase()}:${limit}`, 12 * 3_600_000, async () => {
    const places = await placesPost("places:searchText", { textQuery: query, pageSize: limit });
    const results: GeoResult[] = [];
    for (const place of places) {
      const name = place.displayName?.text;
      if (!name || !place.location) continue;
      const country = place.addressComponents?.find((component) => component.types.includes("country"));
      results.push({
        provider: "google",
        providerRef: place.id,
        name,
        displayName: place.formattedAddress ? (place.formattedAddress.startsWith(name) ? place.formattedAddress : `${name}, ${place.formattedAddress}`) : name,
        kind: place.primaryType ?? "place",
        country: country?.longText,
        countryCode: country?.shortText?.toUpperCase(),
        latitude: place.location.latitude,
        longitude: place.location.longitude,
      });
    }
    return results;
  });
}

// ───────────── Routes API ─────────────

const GOOGLE_MODE: Record<TravelMode, string> = { driving: "DRIVE", walking: "WALK", cycling: "BICYCLE", transit: "TRANSIT" };

function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1] as const) {
      let shift = 0;
      let result = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lng += delta;
    }
    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

export async function googleRoute(points: { lat: number; lng: number }[], mode: TravelMode): Promise<RouteResult> {
  const waypoint = (point: { lat: number; lng: number }) => ({ location: { latLng: { latitude: point.lat, longitude: point.lng } } });
  const data = await fetchJson<{
    routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string }; legs?: { distanceMeters?: number; duration?: string }[] }[];
  }>("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key(),
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration",
    },
    body: JSON.stringify({
      origin: waypoint(points[0]),
      destination: waypoint(points[points.length - 1]),
      intermediates: mode === "transit" ? undefined : points.slice(1, -1).map(waypoint),
      travelMode: GOOGLE_MODE[mode],
    }),
    timeoutMs: 12_000,
    provider: "Google Routes",
  });
  const route = data.routes?.[0];
  if (!route) throw new Error("No route found");
  const seconds = (value?: string) => (value ? Number.parseInt(value, 10) || 0 : 0);
  return {
    mode,
    provider: "Google Routes",
    distanceMeters: route.distanceMeters ?? 0,
    durationSeconds: seconds(route.duration),
    legs: (route.legs ?? []).map((leg) => ({ distanceMeters: leg.distanceMeters ?? 0, durationSeconds: seconds(leg.duration) })),
    path: route.polyline?.encodedPolyline ? decodePolyline(route.polyline.encodedPolyline) : points.map((point) => [point.lat, point.lng]),
  };
}
