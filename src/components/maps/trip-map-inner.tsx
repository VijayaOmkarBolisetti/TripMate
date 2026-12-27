"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ExternalLink, LocateFixed } from "lucide-react";
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { toast } from "sonner";
import { categoryStyle } from "@/constants/categories";
import { mapsDirectionsUrl } from "@/lib/geo";
import { cn } from "@/lib/utils";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  /** Key of CATEGORY_STYLES — decides the marker icon and colour. */
  category: string;
  subtitle?: string;
  description?: string;
  /** Short text shown in the pin instead of the icon, e.g. the stop number. */
  label?: string;
}

export interface MapRoute {
  id: string;
  /** [lat, lng] pairs. */
  path: [number, number][];
  color?: string;
  dashed?: boolean;
}

export interface TripMapProps {
  markers: MapMarker[];
  routes?: MapRoute[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Called when the user clicks an empty spot on the map. */
  onMapClick?: (lat: number, lng: number) => void;
  /** Shows a "my location" button. The browser asks for permission only when it is pressed. */
  allowLocate?: boolean;
  /** Fallback centre when there are no markers. */
  center?: [number, number];
  zoom?: number;
  className?: string;
  /** Extra content rendered inside a marker popup (e.g. an "Add to day" button). */
  renderPopupAction?: (marker: MapMarker) => React.ReactNode;
}

const iconCache = new Map<string, L.DivIcon>();

function markerIcon(category: string, label: string | undefined, selected: boolean): L.DivIcon {
  const key = `${category}|${label ?? ""}|${selected}`;
  const cachedIcon = iconCache.get(key);
  if (cachedIcon) return cachedIcon;
  const style = categoryStyle(category);
  const size = selected ? 38 : 30;
  const inner = label
    ? `<span style="font:600 ${selected ? 14 : 12}px/1 system-ui,sans-serif">${label.replace(/[<>&]/g, "")}</span>`
    : renderToStaticMarkup(createElement(style.icon, { size: selected ? 18 : 15, strokeWidth: 2.2 }));
  const html = `<div style="width:${size}px;height:${size}px;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);background:${style.color};border:2px solid #fff;box-shadow:0 2px 8px rgb(0 0 0 / ${selected ? 0.45 : 0.3});display:grid;place-items:center"><div style="transform:rotate(45deg);color:#fff;display:grid;place-items:center">${inner}</div></div>`;
  const icon = L.divIcon({ html, className: "tm-marker", iconSize: [size, size], iconAnchor: [size / 2, size], popupAnchor: [0, -size] });
  iconCache.set(key, icon);
  return icon;
}

function FitToContent({ markers, routes }: { markers: MapMarker[]; routes: MapRoute[] }) {
  const map = useMap();
  const signature = useMemo(() => markers.map((marker) => `${marker.lat.toFixed(4)},${marker.lng.toFixed(4)}`).join("|") + `#${routes.length}`, [markers, routes.length]);
  useEffect(() => {
    const points: L.LatLngExpression[] = [...markers.map((marker) => [marker.lat, marker.lng] as [number, number]), ...routes.flatMap((route) => route.path)];
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 13);
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
    // Re-fit only when the set of points changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, map]);
  return null;
}

function FlyToSelected({ marker }: { marker: MapMarker | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (marker) map.panTo([marker.lat, marker.lng], { animate: true });
  }, [marker, map]);
  return null;
}

function ClickHandler({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onMapClick?.(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function LocateControl({ onLocated }: { onLocated: (position: [number, number]) => void }) {
  const map = useMap();
  const [busy, setBusy] = useState(false);
  const locate = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Your browser does not support location.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        onLocated(point);
        map.setView(point, 14);
        setBusy(false);
      },
      () => {
        toast.error("Location permission was not granted.");
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  return (
    <button
      type="button"
      onClick={locate}
      disabled={busy}
      aria-label="Show my location"
      className="absolute right-3 bottom-6 z-[500] grid size-9 place-items-center rounded-lg border bg-background shadow-md transition hover:bg-muted disabled:opacity-60"
    >
      <LocateFixed className={cn("size-4", busy && "animate-pulse")} />
    </button>
  );
}

export default function TripMapInner({ markers, routes = [], selectedId, onSelect, onMapClick, allowLocate, center = [20.5937, 78.9629], zoom = 4, className, renderPopupAction }: TripMapProps) {
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const markerRefs = useRef(new Map<string, L.Marker>());
  const selected = markers.find((marker) => marker.id === selectedId);

  useEffect(() => {
    if (selectedId) markerRefs.current.get(selectedId)?.openPopup();
  }, [selectedId]);

  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="h-full w-full" attributionControl>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        <FitToContent markers={markers} routes={routes} />
        <FlyToSelected marker={selected} />
        <ClickHandler onMapClick={onMapClick} />
        {routes.map((route) => (
          <Polyline key={route.id} positions={route.path} pathOptions={{ color: route.color ?? "#0f6b78", weight: 4, opacity: 0.8, dashArray: route.dashed ? "6 8" : undefined }} />
        ))}
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            position={[marker.lat, marker.lng]}
            icon={markerIcon(marker.category, marker.label, marker.id === selectedId)}
            zIndexOffset={marker.id === selectedId ? 1000 : 0}
            ref={(instance) => {
              if (instance) markerRefs.current.set(marker.id, instance);
              else markerRefs.current.delete(marker.id);
            }}
            eventHandlers={{ click: () => onSelect?.(marker.id) }}
          >
            <Popup>
              <div className="min-w-44 space-y-1">
                <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">{categoryStyle(marker.category).label}</p>
                <p className="text-sm leading-snug font-semibold text-foreground">{marker.title}</p>
                {marker.subtitle ? <p className="text-xs text-muted-foreground">{marker.subtitle}</p> : null}
                {marker.description ? <p className="line-clamp-3 text-xs text-foreground/80">{marker.description}</p> : null}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                  <a href={mapsDirectionsUrl(marker.lat, marker.lng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    Open in Google Maps <ExternalLink className="size-3" />
                  </a>
                  {renderPopupAction?.(marker)}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
        {userPosition ? (
          <Marker position={userPosition} icon={L.divIcon({ className: "tm-marker", iconSize: [18, 18], iconAnchor: [9, 9], html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 4px rgb(37 99 235 / 0.25)"></div>' })}>
            <Popup>You are here</Popup>
          </Marker>
        ) : null}
        {allowLocate ? <LocateControl onLocated={setUserPosition} /> : null}
      </MapContainer>
    </div>
  );
}
