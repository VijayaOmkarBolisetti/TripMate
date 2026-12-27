import "server-only";
import { cached, fetchJson, osmUserAgent } from "@/lib/http";
import { env } from "@/lib/env";
import { googleRoute } from "@/services/google-maps/client";
import type { RouteResult, TravelMode } from "@/types";

// Routing. Free default: the OSRM servers run by FOSSGIS (routing.openstreetmap.de).
// Google Routes is used when GOOGLE_MAPS_SERVER_API_KEY is set (and is required for transit).

export interface LatLng {
  lat: number;
  lng: number;
}

const OSRM_PROFILE: Record<Exclude<TravelMode, "transit">, string> = { driving: "routed-car", walking: "routed-foot", cycling: "routed-bike" };

export class RouteUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RouteUnavailableError";
  }
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry?: { coordinates: [number, number][] };
  legs: { distance: number; duration: number }[];
}

const coordString = (points: LatLng[]) => points.map((point) => `${point.lng.toFixed(6)},${point.lat.toFixed(6)}`).join(";");

async function osrmRoute(points: LatLng[], mode: Exclude<TravelMode, "transit">, withGeometry: boolean): Promise<RouteResult> {
  const url = `https://routing.openstreetmap.de/${OSRM_PROFILE[mode]}/route/v1/driving/${coordString(points)}?overview=${withGeometry ? "simplified" : "false"}&geometries=geojson&steps=false`;
  const data = await fetchJson<{ code: string; routes?: OsrmRoute[] }>(url, { headers: { "User-Agent": osmUserAgent() }, timeoutMs: 12_000, provider: "OSRM (OpenStreetMap)" });
  const route = data.routes?.[0];
  if (data.code !== "Ok" || !route) throw new RouteUnavailableError("No route could be found between these points.");
  return {
    mode,
    provider: "OSRM (OpenStreetMap)",
    distanceMeters: Math.round(route.distance),
    durationSeconds: Math.round(route.duration),
    legs: route.legs.map((leg) => ({ distanceMeters: Math.round(leg.distance), durationSeconds: Math.round(leg.duration) })),
    path: route.geometry?.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]) ?? points.map((point) => [point.lat, point.lng]),
  };
}

/** Route through the points in order. Throws RouteUnavailableError when the mode is not supported. */
export async function computeRoute(points: LatLng[], mode: TravelMode = "driving", withGeometry = true): Promise<RouteResult> {
  if (points.length < 2) throw new RouteUnavailableError("At least two points are needed for a route.");
  if (points.length > 25) throw new RouteUnavailableError("Too many stops for one route (maximum 25).");
  const key = `route:${mode}:${withGeometry ? "g" : "n"}:${coordString(points)}`;
  return cached(key, 6 * 3_600_000, async () => {
    if (env.googleMapsServerKey) {
      try {
        return await googleRoute(points, mode);
      } catch (error) {
        if (mode === "transit") throw new RouteUnavailableError("No public-transport route was found for this trip.");
        console.warn("[routes] Google Routes failed, falling back to OSRM", error);
      }
    }
    if (mode === "transit") {
      throw new RouteUnavailableError("Public-transport routing needs a Google Maps key. Add GOOGLE_MAPS_SERVER_API_KEY to enable it.");
    }
    return osrmRoute(points, mode, withGeometry);
  });
}

/**
 * Best visiting order for a set of stops (travelling-salesman heuristic from OSRM's trip service).
 * The first point stays first. Returns the new order as indexes into `points`.
 */
export async function optimizeOrder(points: LatLng[], mode: Exclude<TravelMode, "transit"> = "driving", roundTrip = false): Promise<{ order: number[]; distanceMeters: number; durationSeconds: number; provider: string }> {
  if (points.length < 3) return { order: points.map((_, index) => index), distanceMeters: 0, durationSeconds: 0, provider: "none" };
  if (points.length > 25) throw new RouteUnavailableError("Too many stops to optimise (maximum 25).");
  const url = `https://routing.openstreetmap.de/${OSRM_PROFILE[mode]}/trip/v1/driving/${coordString(points)}?source=first&roundtrip=${roundTrip}&${roundTrip ? "" : "destination=any&"}overview=false`;
  const data = await fetchJson<{ code: string; waypoints?: { waypoint_index: number }[]; trips?: { distance: number; duration: number }[] }>(url, {
    headers: { "User-Agent": osmUserAgent() },
    timeoutMs: 15_000,
    provider: "OSRM (OpenStreetMap)",
  });
  if (data.code !== "Ok" || !data.waypoints || !data.trips?.[0]) throw new RouteUnavailableError("These stops could not be optimised.");
  // waypoints[i].waypoint_index is the position of input point i in the optimised trip.
  const order = data.waypoints.map((waypoint, inputIndex) => ({ inputIndex, position: waypoint.waypoint_index })).sort((a, b) => a.position - b.position).map((entry) => entry.inputIndex);
  return { order, distanceMeters: Math.round(data.trips[0].distance), durationSeconds: Math.round(data.trips[0].duration), provider: "OSRM (OpenStreetMap)" };
}
