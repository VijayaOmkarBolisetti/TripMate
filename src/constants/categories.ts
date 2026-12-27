import {
  Bed, Camera, Coffee, Compass, Footprints, Gem, Home, Landmark, MapPin, Mountain, ShoppingBag, Soup, Sparkles, Trees, Umbrella, UtensilsCrossed, Waves, Church,
  type LucideIcon,
} from "lucide-react";

export interface CategoryStyle {
  label: string;
  icon: LucideIcon;
  /** Marker / accent colour (hex so it also works inside Leaflet HTML markers). */
  color: string;
  group: "sight" | "food" | "stay" | "gem" | "other";
}

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  attraction: { label: "Attraction", icon: Landmark, color: "#0f6b78", group: "sight" },
  museum: { label: "Museum", icon: Landmark, color: "#5b5bd6", group: "sight" },
  viewpoint: { label: "Viewpoint", icon: Camera, color: "#0e7490", group: "sight" },
  nature: { label: "Nature", icon: Trees, color: "#2f855a", group: "sight" },
  beach: { label: "Beach", icon: Umbrella, color: "#d97706", group: "sight" },
  waterfall: { label: "Waterfall", icon: Waves, color: "#0284c7", group: "sight" },
  temple: { label: "Place of worship", icon: Church, color: "#b45309", group: "sight" },
  market: { label: "Market", icon: ShoppingBag, color: "#be185d", group: "sight" },
  village: { label: "Village", icon: Home, color: "#7c6f57", group: "sight" },
  trail: { label: "Trail", icon: Footprints, color: "#4d7c0f", group: "sight" },
  activity: { label: "Activity", icon: Compass, color: "#0f6b78", group: "sight" },
  hidden_gem: { label: "Hidden gem", icon: Gem, color: "#7c3aed", group: "gem" },
  restaurant: { label: "Restaurant", icon: UtensilsCrossed, color: "#dc2626", group: "food" },
  cafe: { label: "Café", icon: Coffee, color: "#a16207", group: "food" },
  street_food: { label: "Street food", icon: Soup, color: "#ea580c", group: "food" },
  hotel: { label: "Stay", icon: Bed, color: "#1d4ed8", group: "stay" },
  mountain: { label: "Mountain", icon: Mountain, color: "#475569", group: "sight" },
  other: { label: "Place", icon: MapPin, color: "#475569", group: "other" },
  destination: { label: "Destination", icon: Sparkles, color: "#0f6b78", group: "other" },
};

export function categoryStyle(category: string | null | undefined): CategoryStyle {
  return CATEGORY_STYLES[category ?? "other"] ?? CATEGORY_STYLES.other;
}

export const MAP_FILTERS = [
  { value: "sight", label: "Sights" },
  { value: "food", label: "Food" },
  { value: "stay", label: "Stays" },
  { value: "gem", label: "Hidden gems" },
] as const;
