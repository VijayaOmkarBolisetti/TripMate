import "server-only";
import { cached, fetchJson, osmUserAgent, UpstreamError } from "@/lib/http";
import { haversine, mapsSearchUrl } from "@/lib/geo";
import type { GeoResult, PlaceCategory, PlaceResult } from "@/types";

// OpenStreetMap stack: Photon (search/autocomplete) + Overpass (points of interest).
// Free and keyless; please keep request volume low and cached.

const PHOTON = "https://photon.komoot.io";
const OVERPASS_ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    country?: string;
    countrycode?: string;
    state?: string;
    county?: string;
    city?: string;
    type?: string;
  };
}

function photonToGeo(feature: PhotonFeature): GeoResult | null {
  const p = feature.properties;
  if (!p.name) return null;
  const [lng, lat] = feature.geometry.coordinates;
  const parts = [p.name, p.city !== p.name ? p.city : undefined, p.state !== p.name ? p.state : undefined, p.country !== p.name ? p.country : undefined];
  return {
    provider: "osm",
    providerRef: `${p.osm_type ?? "N"}${p.osm_id ?? `${lat},${lng}`}`,
    name: p.name,
    displayName: parts.filter(Boolean).join(", "),
    kind: p.type ?? p.osm_value ?? "place",
    country: p.country,
    countryCode: p.countrycode?.toUpperCase(),
    latitude: lat,
    longitude: lng,
  };
}

/** Free-text place search, optionally biased towards a location. */
export async function osmSearch(query: string, bias?: { lat: number; lng: number }, limit = 7): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ q, limit: String(limit), lang: "en" });
  if (bias) {
    params.set("lat", String(bias.lat));
    params.set("lon", String(bias.lng));
  }
  const key = `photon:${params.toString()}`;
  return cached(key, 6 * 3_600_000, async () => {
    const data = await fetchJson<{ features: PhotonFeature[] }>(`${PHOTON}/api/?${params}`, {
      headers: { "User-Agent": osmUserAgent() },
      timeoutMs: 8000,
      provider: "Photon (OpenStreetMap)",
    });
    const seen = new Set<string>();
    const results: GeoResult[] = [];
    for (const feature of data.features ?? []) {
      const geo = photonToGeo(feature);
      if (!geo || seen.has(geo.displayName)) continue;
      seen.add(geo.displayName);
      results.push(geo);
    }
    return results;
  });
}

export async function osmReverse(lat: number, lng: number): Promise<GeoResult | null> {
  return cached(`photon:rev:${lat.toFixed(3)},${lng.toFixed(3)}`, 24 * 3_600_000, async () => {
    const data = await fetchJson<{ features: PhotonFeature[] }>(`${PHOTON}/reverse?lat=${lat}&lon=${lng}&lang=en`, {
      headers: { "User-Agent": osmUserAgent() },
      timeoutMs: 8000,
      provider: "Photon (OpenStreetMap)",
    });
    const feature = data.features?.[0];
    return feature ? photonToGeo(feature) : null;
  });
}

// ───────────── Overpass ─────────────

export type PoiGroup = "attractions" | "restaurants" | "hotels" | "gems";

const FILTERS: Record<PoiGroup, string[]> = {
  attractions: [
    '["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|theme_park|aquarium)$"]["name"]',
    '["historic"~"^(monument|castle|fort|ruins|archaeological_site|palace|city_gate|temple)$"]["name"]',
    '["amenity"="place_of_worship"]["name"]["wikidata"]',
    '["leisure"~"^(park|garden|nature_reserve)$"]["name"]["wikidata"]',
    '["natural"~"^(beach|peak|waterfall|cave_entrance)$"]["name"]["wikidata"]',
  ],
  restaurants: ['["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]["name"]'],
  hotels: ['["tourism"~"^(hotel|hostel|guest_house|resort|motel|apartment|chalet)$"]["name"]'],
  gems: [
    '["natural"~"^(beach|waterfall|peak|cave_entrance|hot_spring|spring)$"]["name"]',
    '["waterway"="waterfall"]["name"]',
    '["tourism"~"^(viewpoint|attraction|artwork)$"]["name"]',
    '["amenity"~"^(place_of_worship|marketplace)$"]["name"]',
    '["leisure"="nature_reserve"]["name"]',
    '["place"~"^(village|hamlet)$"]["name"]["tourism"]',
    '["route"="hiking"]["name"]',
    '["historic"~"^(ruins|archaeological_site|fort|monument|wayside_shrine)$"]["name"]',
  ],
};

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function buildQuery(group: PoiGroup, lat: number, lng: number, radius: number, limit: number): string {
  const around = `(around:${Math.round(radius)},${lat},${lng})`;
  const body = FILTERS[group].map((filter) => `nwr${filter}${around};`).join("");
  return `[out:json][timeout:25];(${body});out center tags ${limit};`;
}

async function overpass(query: string): Promise<OverpassElement[]> {
  let lastError: unknown;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const data = await fetchJson<{ elements: OverpassElement[] }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": osmUserAgent() },
        body: `data=${encodeURIComponent(query)}`,
        timeoutMs: 28_000,
        retries: 0,
        provider: "Overpass (OpenStreetMap)",
      });
      return data.elements ?? [];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new UpstreamError("Overpass is unavailable", undefined, "Overpass (OpenStreetMap)");
}

function categorize(tags: Record<string, string>): PlaceCategory {
  const { tourism, amenity, natural, historic, leisure, waterway, place, route, cuisine } = tags;
  if (amenity === "restaurant" || amenity === "food_court") return "restaurant";
  if (amenity === "cafe") return "cafe";
  if (amenity === "fast_food") return cuisine?.includes("street") ? "street_food" : "street_food";
  if (tourism && ["hotel", "hostel", "guest_house", "resort", "motel", "apartment", "chalet"].includes(tourism)) return "hotel";
  if (natural === "beach") return "beach";
  if (natural === "waterfall" || waterway === "waterfall") return "waterfall";
  if (tourism === "viewpoint" || natural === "peak") return "viewpoint";
  if (amenity === "place_of_worship" || historic === "temple" || historic === "wayside_shrine") return "temple";
  if (amenity === "marketplace") return "market";
  if (place === "village" || place === "hamlet") return "village";
  if (route === "hiking") return "trail";
  if (tourism === "museum" || tourism === "gallery") return "museum";
  if (leisure === "nature_reserve" || leisure === "park" || leisure === "garden" || natural) return "nature";
  return "attraction";
}

const ACCOMMODATION_LABEL: Record<string, string> = {
  hotel: "Hotel",
  hostel: "Hostel",
  guest_house: "Guest house / homestay",
  resort: "Resort",
  motel: "Motel",
  apartment: "Apartment",
  chalet: "Chalet",
};

function buildAddress(tags: Record<string, string>): string | undefined {
  if (tags["addr:full"]) return tags["addr:full"];
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const parts = [street, tags["addr:suburb"], tags["addr:city"] ?? tags["addr:town"] ?? tags["addr:village"], tags["addr:state"], tags["addr:postcode"]];
  const joined = parts.filter(Boolean).join(", ");
  return joined || undefined;
}

function wikipediaUrl(tag?: string): string | undefined {
  if (!tag) return undefined;
  const index = tag.indexOf(":");
  if (index < 1) return undefined;
  const lang = tag.slice(0, index);
  const title = tag.slice(index + 1).replace(/ /g, "_");
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
}

function commonsImage(tags: Record<string, string>): string | undefined {
  const image = tags.image;
  if (image?.startsWith("https://")) return image;
  const commons = tags.wikimedia_commons;
  if (commons?.startsWith("File:")) {
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commons.slice(5))}?width=640`;
  }
  return undefined;
}

function dietaryTags(tags: Record<string, string>): string[] {
  const out: string[] = [];
  const yes = (key: string) => tags[key] === "yes" || tags[key] === "only";
  if (yes("diet:vegetarian")) out.push(tags["diet:vegetarian"] === "only" ? "vegetarian_only" : "vegetarian");
  if (yes("diet:vegan")) out.push(tags["diet:vegan"] === "only" ? "vegan_only" : "vegan");
  if (yes("diet:halal")) out.push("halal");
  if (yes("diet:jain")) out.push("jain");
  if (yes("diet:kosher")) out.push("kosher");
  if (yes("diet:gluten_free")) out.push("gluten_free");
  return out;
}

function amenityTags(tags: Record<string, string>): string[] {
  const out: string[] = [];
  if (tags.internet_access && tags.internet_access !== "no") out.push("Wi-Fi");
  if (tags.swimming_pool === "yes") out.push("Pool");
  if (tags.air_conditioning === "yes") out.push("Air conditioning");
  if (tags.parking && tags.parking !== "no") out.push("Parking");
  if (tags.breakfast === "yes") out.push("Breakfast");
  if (tags.bar === "yes") out.push("Bar");
  if (tags.restaurant === "yes") out.push("Restaurant");
  if (tags.wheelchair === "yes") out.push("Wheelchair accessible");
  if (tags.outdoor_seating === "yes") out.push("Outdoor seating");
  if (tags.takeaway === "yes") out.push("Takeaway");
  return out;
}

function toPlace(element: OverpassElement, origin: { lat: number; lng: number }): PlaceResult | null {
  const tags = element.tags ?? {};
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  const name = tags["name:en"] ?? tags.name;
  if (lat == null || lng == null || !name) return null;

  const documented = Boolean(tags.wikipedia || tags.wikidata);
  const stars = tags.stars ? Number.parseFloat(tags.stars) : undefined;
  const fee =
    tags.fee === "no" ? "Free entry (per OpenStreetMap)" : tags.charge ? `Entry fee: ${tags.charge} (per OpenStreetMap)` : tags.fee === "yes" ? "Entry fee applies (amount not listed)" : undefined;

  return {
    provider: "osm",
    providerRef: `${element.type[0].toUpperCase()}${element.id}`,
    name,
    category: categorize(tags),
    latitude: lat,
    longitude: lng,
    address: buildAddress(tags),
    description: tags.description ?? tags["description:en"],
    imageUrl: commonsImage(tags),
    website: tags.website ?? tags["contact:website"],
    phone: tags.phone ?? tags["contact:phone"],
    wikipediaUrl: wikipediaUrl(tags.wikipedia),
    openingHours: tags.opening_hours,
    cuisine: tags.cuisine ? tags.cuisine.split(";").map((c) => c.trim().replace(/_/g, " ")).filter(Boolean) : undefined,
    dietary: dietaryTags(tags),
    stars: stars && Number.isFinite(stars) ? stars : undefined,
    accommodationType: tags.tourism ? ACCOMMODATION_LABEL[tags.tourism] : undefined,
    amenities: amenityTags(tags),
    fee,
    wheelchair: tags.wheelchair,
    popularity: documented ? "popular" : "lesser_known",
    popularityBasis: documented
      ? "Has a Wikipedia/Wikidata entry, so it is a documented, well-known place."
      : "Mapped in OpenStreetMap but has no Wikipedia/Wikidata entry — a sign it is less visited. Not a guarantee.",
    distanceMeters: Math.round(haversine(origin.lat, origin.lng, lat, lng)),
    mapsUrl: mapsSearchUrl(name, lat, lng),
  };
}

/** Real points of interest around a coordinate, nearest first. */
export async function osmNearby(group: PoiGroup, lat: number, lng: number, radiusMeters: number, limit = 120): Promise<PlaceResult[]> {
  const key = `overpass:${group}:${lat.toFixed(2)},${lng.toFixed(2)}:${Math.round(radiusMeters / 500)}:${limit}`;
  return cached(key, 12 * 3_600_000, async () => {
    const elements = await overpass(buildQuery(group, lat, lng, radiusMeters, limit));
    const seen = new Set<string>();
    const places: PlaceResult[] = [];
    for (const element of elements) {
      const place = toPlace(element, { lat, lng });
      if (!place) continue;
      const dedupe = `${place.name.toLowerCase()}|${place.latitude.toFixed(3)}|${place.longitude.toFixed(3)}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      places.push(place);
    }
    return places.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  });
}
