import "server-only";
import { env } from "@/lib/env";
import { haversine, nameSimilarity } from "@/lib/geo";
import { googleGeoSearch, googleNearby, googleTextSearch } from "@/services/google-maps/client";
import { osmNearby, osmSearch, type PoiGroup } from "@/services/places/osm";
import { enrichFromWikipedia, wikiNearby } from "@/services/places/wikipedia";
import type { GeoResult, PlaceResult } from "@/types";

export type { PoiGroup };

const googleEnabled = () => Boolean(env.googleMapsServerKey);

/** Destination / place autocomplete. Google when configured, otherwise OpenStreetMap (Photon). */
export async function searchDestinations(query: string, bias?: { lat: number; lng: number }): Promise<GeoResult[]> {
  if (googleEnabled()) {
    try {
      return await googleGeoSearch(query);
    } catch (error) {
      console.warn("[places] Google search failed, falling back to OpenStreetMap", error);
    }
  }
  return osmSearch(query, bias);
}

/** Real places of one group near a coordinate. */
export async function nearbyPlaces(group: PoiGroup, lat: number, lng: number, radiusMeters: number, limit = 120): Promise<PlaceResult[]> {
  if (googleEnabled()) {
    try {
      const results = await googleNearby(group, lat, lng, radiusMeters);
      if (results.length) return results;
    } catch (error) {
      console.warn("[places] Google nearby failed, falling back to OpenStreetMap", error);
    }
  }
  const places = await osmNearby(group, lat, lng, radiusMeters, limit);
  return enrichFromWikipedia(places);
}

/**
 * Attractions for itinerary planning: OpenStreetMap tourism places merged with Wikipedia-documented
 * places nearby (which carry photos and descriptions).
 */
export async function attractionCandidates(lat: number, lng: number, radiusMeters: number): Promise<PlaceResult[]> {
  const [osm, wiki] = await Promise.allSettled([nearbyPlaces("attractions", lat, lng, radiusMeters, 150), googleEnabled() ? Promise.resolve([]) : wikiNearby(lat, lng, radiusMeters, 40)]);
  const base = osm.status === "fulfilled" ? osm.value : [];
  const documented = wiki.status === "fulfilled" ? wiki.value : [];
  if (osm.status === "rejected" && wiki.status === "rejected") throw osm.reason;

  // Use Wikipedia entries to enrich matching OSM places; do not add un-typed Wikipedia pages
  // (schools, stations…) unless OSM returned very little.
  for (const page of documented) {
    const match = base.find((place) => haversine(place.latitude, place.longitude, page.latitude, page.longitude) < 400 && nameSimilarity(place.name, page.name) >= 0.6);
    if (match) {
      match.imageUrl ??= page.imageUrl;
      match.description ??= page.description;
      match.wikipediaUrl ??= page.wikipediaUrl;
      match.popularity = "popular";
      match.popularityBasis = "Has its own Wikipedia article.";
    }
  }
  if (base.length < 8) {
    for (const page of documented) {
      if (!base.some((place) => nameSimilarity(place.name, page.name) >= 0.8)) base.push(page);
    }
  }
  return rankPlaces(base);
}

/** Orders places so documented, photographed and nearby ones come first. */
export function rankPlaces(places: PlaceResult[]): PlaceResult[] {
  const score = (place: PlaceResult) => {
    let value = 0;
    if (place.popularity === "popular") value += 3;
    if (place.imageUrl) value += 2;
    if (place.description) value += 1;
    if (place.rating) value += place.rating / 2;
    if (place.website) value += 0.5;
    value -= Math.min(3, (place.distanceMeters ?? 0) / 8000);
    return value;
  };
  return [...places].sort((a, b) => score(b) - score(a));
}

/**
 * Tries to match a free-text place name (e.g. an AI suggestion) to a real provider record near a
 * location. Returns null when nothing convincing is found — the caller must then treat it as unverified.
 */
export async function verifyPlace(name: string, near: { lat: number; lng: number }, maxDistanceMeters = 60_000): Promise<PlaceResult | null> {
  try {
    if (googleEnabled()) {
      const results = await googleTextSearch(name, near, 3);
      const match = results.find((place) => nameSimilarity(place.name, name) >= 0.6 && haversine(near.lat, near.lng, place.latitude, place.longitude) <= maxDistanceMeters);
      if (match) return match;
    }
    const results = await osmSearch(name, near, 5);
    for (const geo of results) {
      const distance = haversine(near.lat, near.lng, geo.latitude, geo.longitude);
      if (distance > maxDistanceMeters || nameSimilarity(geo.name, name) < 0.6) continue;
      return {
        provider: "osm",
        providerRef: geo.providerRef,
        name: geo.name,
        category: "attraction",
        latitude: geo.latitude,
        longitude: geo.longitude,
        address: geo.displayName,
        popularity: "unknown",
        distanceMeters: Math.round(distance),
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${geo.name} @${geo.latitude},${geo.longitude}`)}`,
      };
    }
  } catch (error) {
    console.warn(`[places] verification failed for "${name}"`, error);
  }
  return null;
}
