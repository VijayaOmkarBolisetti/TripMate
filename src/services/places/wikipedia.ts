import "server-only";
import { cached, fetchJson, osmUserAgent } from "@/lib/http";
import { haversine, mapsSearchUrl } from "@/lib/geo";
import type { PlaceResult } from "@/types";

const API = "https://en.wikipedia.org/w/api.php";
const headers = () => ({ "User-Agent": osmUserAgent(), "Api-User-Agent": osmUserAgent() });

interface WikiPage {
  pageid: number;
  title: string;
  extract?: string;
  thumbnail?: { source: string };
  coordinates?: { lat: number; lon: number }[];
  fullurl?: string;
  description?: string;
}

export interface WikiSummary {
  title: string;
  description?: string;
  extract?: string;
  imageUrl?: string;
  url?: string;
}

/** Summary + lead image for a Wikipedia article title. Returns null when there is no such article. */
export async function wikiSummary(title: string): Promise<WikiSummary | null> {
  const key = `wiki:summary:${title.toLowerCase()}`;
  return cached(key, 7 * 24 * 3_600_000, async () => {
      const data = await fetchJson<{
        type?: string;
        title: string;
        description?: string;
        extract?: string;
        thumbnail?: { source: string };
        originalimage?: { source: string };
        content_urls?: { desktop?: { page?: string } };
      }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}?redirect=true`, {
        headers: headers(),
        timeoutMs: 8000,
        retries: 0,
        provider: "Wikipedia",
      });
      if (data.type === "disambiguation") return null;
      return {
        title: data.title,
        description: data.description,
        extract: data.extract,
        imageUrl: data.thumbnail?.source ?? data.originalimage?.source,
        url: data.content_urls?.desktop?.page,
      };
  }).catch(() => null);
}

/** Lead image for a destination name, preferring a larger rendition. */
export async function wikiImage(title: string, width = 960): Promise<string | null> {
  const key = `wiki:image:${title.toLowerCase()}:${width}`;
  return cached(key, 7 * 24 * 3_600_000, async () => {
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        formatversion: "2",
        redirects: "1",
        prop: "pageimages",
        piprop: "thumbnail",
        pithumbsize: String(width),
        titles: title,
      });
      const data = await fetchJson<{ query?: { pages?: WikiPage[] } }>(`${API}?${params}`, { headers: headers(), timeoutMs: 8000, retries: 0, provider: "Wikipedia" });
      return data.query?.pages?.[0]?.thumbnail?.source ?? null;
  }).catch(() => null);
}

/** Notable (Wikipedia-documented) places around a coordinate, with images and short descriptions. */
export async function wikiNearby(lat: number, lng: number, radiusMeters = 10_000, limit = 40): Promise<PlaceResult[]> {
  const key = `wiki:geo:${lat.toFixed(2)},${lng.toFixed(2)}:${radiusMeters}:${limit}`;
  return cached(key, 24 * 3_600_000, async () => {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      generator: "geosearch",
      ggscoord: `${lat}|${lng}`,
      ggsradius: String(Math.min(10_000, Math.round(radiusMeters))),
      ggslimit: String(Math.min(50, limit)),
      prop: "pageimages|extracts|coordinates|info|description",
      piprop: "thumbnail",
      pithumbsize: "640",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      exlimit: "max",
      inprop: "url",
      colimit: "max",
    });
    const data = await fetchJson<{ query?: { pages?: WikiPage[] } }>(`${API}?${params}`, { headers: headers(), timeoutMs: 10_000, provider: "Wikipedia" });
    const places: PlaceResult[] = [];
    for (const page of data.query?.pages ?? []) {
      const coord = page.coordinates?.[0];
      if (!coord) continue;
      places.push({
        provider: "wikipedia",
        providerRef: String(page.pageid),
        name: page.title,
        category: "attraction",
        latitude: coord.lat,
        longitude: coord.lon,
        description: page.extract?.trim() || page.description,
        imageUrl: page.thumbnail?.source,
        wikipediaUrl: page.fullurl,
        popularity: "popular",
        popularityBasis: "Has its own Wikipedia article.",
        distanceMeters: Math.round(haversine(lat, lng, coord.lat, coord.lon)),
        mapsUrl: mapsSearchUrl(page.title, coord.lat, coord.lon),
      });
    }
    return places.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  });
}

/** Fills in images and descriptions for places that link to an English Wikipedia article. */
export async function enrichFromWikipedia(places: PlaceResult[]): Promise<PlaceResult[]> {
  const titled = places
    .map((place) => {
      const match = place.wikipediaUrl?.match(/^https:\/\/en\.wikipedia\.org\/wiki\/(.+)$/);
      return match ? { place, title: decodeURIComponent(match[1]).replace(/_/g, " ") } : null;
    })
    .filter((entry): entry is { place: PlaceResult; title: string } => entry !== null && (!entry.place.imageUrl || !entry.place.description))
    .slice(0, 50);
  if (!titled.length) return places;

  try {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      redirects: "1",
      prop: "pageimages|extracts",
      piprop: "thumbnail",
      pithumbsize: "640",
      pilimit: "50",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      exlimit: "max",
      titles: titled.map((entry) => entry.title).join("|"),
    });
    const data = await fetchJson<{ query?: { pages?: WikiPage[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] } }>(
      `${API}?${params}`,
      { headers: headers(), timeoutMs: 10_000, retries: 0, provider: "Wikipedia" },
    );
    const alias = new Map<string, string>();
    for (const entry of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) alias.set(entry.from, entry.to);
    const pages = new Map((data.query?.pages ?? []).map((page) => [page.title, page]));
    for (const { place, title } of titled) {
      let resolved = title;
      for (let hop = 0; hop < 3 && alias.has(resolved); hop++) resolved = alias.get(resolved)!;
      const page = pages.get(resolved);
      if (!page) continue;
      place.imageUrl ??= page.thumbnail?.source;
      place.description ??= page.extract?.trim() || undefined;
    }
  } catch {
    // Enrichment is best-effort; the places themselves are still valid.
  }
  return places;
}
