"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { TripMapProps } from "@/components/maps/trip-map-inner";

export type { MapMarker, MapRoute, TripMapProps } from "@/components/maps/trip-map-inner";

// Leaflet touches `window`, so the real map only ever renders in the browser.
const Inner = dynamic(() => import("@/components/maps/trip-map-inner"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

/** Interactive map (Leaflet + OpenStreetMap tiles). Give the wrapper a height via `className`. */
export function TripMap(props: TripMapProps) {
  return <Inner {...props} />;
}
