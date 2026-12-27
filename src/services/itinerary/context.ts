import "server-only";
import { addDays } from "@/lib/dates";
import { attractionCandidates, nearbyPlaces, rankPlaces } from "@/services/places";
import { forecastForDates, getWeather } from "@/services/weather";
import type { DestinationDTO, PlaceResult, TimeSlot, TripDTO, WeatherDay } from "@/types";

export type CandidateGroup = "attraction" | "restaurant" | "gem";

export interface Candidate {
  id: string;
  group: CandidateGroup;
  place: PlaceResult;
}

export interface DestinationContext {
  destination: DestinationDTO;
  candidates: Candidate[];
  /** Forecast by date; empty for dates beyond the provider's horizon or when weather is unavailable. */
  weather: Map<string, WeatherDay>;
  warnings: string[];
}

export interface DaySlot {
  dayNumber: number;
  date: string;
  destinationIndex: number;
}

export interface PlannedActivity {
  candidateId: string | null;
  name: string;
  description: string | null;
  category: string;
  timeSlot: TimeSlot;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  /** Estimate for the whole party in the trip currency; null when unknown. */
  estimatedCost: number | null;
  recommendedVisitTime: string | null;
  reasonToVisit: string | null;
  rainAlternative: string | null;
}

export interface PlannedDay {
  dayNumber: number;
  title: string;
  summary: string | null;
  estimatedCost: number | null;
  weatherNote: string | null;
  activities: PlannedActivity[];
}

export interface PlanningContext {
  trip: TripDTO;
  slots: DaySlot[];
  destinations: DestinationContext[];
}

/** Spreads the trip's days across its destinations in order. */
export function allocateDays(trip: TripDTO): DaySlot[] {
  const count = Math.max(1, trip.destinationList.length);
  return Array.from({ length: trip.totalDays }, (_, index) => ({
    dayNumber: index + 1,
    date: addDays(trip.startDate, index),
    destinationIndex: Math.min(count - 1, Math.floor((index * count) / trip.totalDays)),
  }));
}

function matchesDiet(place: PlaceResult, dietary: string[]): boolean {
  const tags = place.dietary ?? [];
  const cuisine = (place.cuisine ?? []).join(" ");
  return dietary.some((diet) => {
    if (diet === "vegetarian" || diet === "jain") return tags.some((tag) => tag.startsWith("vegetarian") || tag.startsWith("vegan") || tag === "jain") || /vegetarian|vegan/.test(cuisine);
    if (diet === "vegan") return tags.some((tag) => tag.startsWith("vegan")) || /vegan/.test(cuisine);
    if (diet === "halal") return tags.includes("halal");
    return false;
  });
}

async function buildDestination(destination: DestinationDTO, index: number, trip: TripDTO, dates: string[]): Promise<DestinationContext> {
  const { latitude: lat, longitude: lng } = destination;
  const dietary = (trip.preference?.dietary ?? []).filter((diet) => !["no_preference", "non_vegetarian"].includes(diet));
  const wantsGems = trip.preference?.interests.includes("hidden_gems") ?? false;
  const warnings: string[] = [];

  const [attractions, restaurants, gems, weather] = await Promise.allSettled([
    attractionCandidates(lat, lng, 12_000),
    nearbyPlaces("restaurants", lat, lng, 5_000, 80),
    nearbyPlaces("gems", lat, lng, 30_000, 120),
    getWeather(lat, lng),
  ]);

  const candidates: Candidate[] = [];
  const prefix = String.fromCharCode(65 + (index % 26));
  let counter = 1;
  const add = (group: CandidateGroup, places: PlaceResult[]) => {
    for (const place of places) {
      if (candidates.some((candidate) => candidate.place.provider === place.provider && candidate.place.providerRef === place.providerRef)) continue;
      candidates.push({ id: `${prefix}${counter++}`, group, place });
    }
  };

  if (attractions.status === "fulfilled") add("attraction", attractions.value.slice(0, 40));
  else warnings.push(`Attractions near ${destination.name} could not be loaded from the map provider.`);

  if (restaurants.status === "fulfilled") {
    const ranked = rankPlaces(restaurants.value.filter((place) => place.category !== "hotel"));
    const preferred = dietary.length ? ranked.filter((place) => matchesDiet(place, dietary)) : [];
    add("restaurant", [...preferred, ...ranked.filter((place) => !preferred.includes(place))].slice(0, 24));
  } else warnings.push(`Restaurants near ${destination.name} could not be loaded from the map provider.`);

  if (gems.status === "fulfilled") {
    const lesserKnown = gems.value.filter((place) => place.popularity === "lesser_known" && !["village"].includes(place.category));
    add("gem", lesserKnown.slice(0, wantsGems ? 18 : 8));
  }

  return {
    destination,
    candidates,
    weather: weather.status === "fulfilled" ? forecastForDates(weather.value, dates) : new Map(),
    warnings,
  };
}

/** Gathers real, provider-verified places and the forecast for every destination of the trip. */
export async function buildPlanningContext(trip: TripDTO, onlyDestinationIndexes?: number[]): Promise<PlanningContext> {
  const slots = allocateDays(trip);
  const destinations = await Promise.all(
    trip.destinationList.map((destination, index) => {
      if (onlyDestinationIndexes && !onlyDestinationIndexes.includes(index)) {
        return Promise.resolve<DestinationContext>({ destination, candidates: [], weather: new Map(), warnings: [] });
      }
      const dates = slots.filter((slot) => slot.destinationIndex === index).map((slot) => slot.date);
      return buildDestination(destination, index, trip, dates);
    }),
  );
  return { trip, slots, destinations };
}

export function findCandidate(context: PlanningContext, id: string | null | undefined): Candidate | undefined {
  if (!id) return undefined;
  for (const destination of context.destinations) {
    const match = destination.candidates.find((candidate) => candidate.id === id);
    if (match) return match;
  }
  return undefined;
}

export function slotForTime(time: string | null): TimeSlot {
  if (!time) return "MORNING";
  const hour = Number.parseInt(time.slice(0, 2), 10);
  if (hour < 12) return "MORNING";
  if (hour < 17) return "AFTERNOON";
  return "EVENING";
}

/** "9:5" / "09:05" → "09:05"; anything else → null. */
export function normalizeTime(value: string | null | undefined): string | null {
  const match = value?.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function addMinutes(time: string, minutes: number): string {
  const [hour, minute] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, hour * 60 + minute + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
