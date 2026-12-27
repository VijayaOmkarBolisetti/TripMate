import "server-only";
import { haversine } from "@/lib/geo";
import { isWetDay } from "@/services/weather";
import { addMinutes, slotForTime, type Candidate, type DaySlot, type PlannedActivity, type PlannedDay, type PlanningContext } from "@/services/itinerary/context";

// Rules-based planner used when no AI key is configured or the AI call fails.
// It only arranges real provider places; it never invents places, prices or descriptions.

const STOPS_PER_PACE: Record<string, number> = { relaxed: 3, balanced: 4, packed: 6 };

const DURATION: Record<string, number> = {
  museum: 100,
  attraction: 75,
  viewpoint: 45,
  nature: 90,
  beach: 120,
  waterfall: 75,
  temple: 45,
  market: 60,
  trail: 150,
  village: 60,
  restaurant: 60,
  cafe: 40,
  street_food: 30,
};

const INDOOR = new Set(["museum", "market", "temple", "restaurant", "cafe"]);

const INTEREST_CATEGORIES: Record<string, string[]> = {
  nature: ["nature", "waterfall", "viewpoint", "trail"],
  beaches: ["beach"],
  mountains: ["viewpoint", "trail"],
  history: ["attraction", "museum"],
  spiritual: ["temple"],
  shopping: ["market"],
  photography: ["viewpoint", "waterfall", "beach"],
  culture: ["museum", "temple", "market"],
  adventure: ["trail", "waterfall", "nature"],
  wildlife: ["nature"],
  relaxation: ["beach", "nature"],
};

function orderByProximity(stops: Candidate[]): Candidate[] {
  if (stops.length < 3) return stops;
  const remaining = [...stops];
  const ordered = [remaining.shift()!];
  while (remaining.length) {
    const last = ordered[ordered.length - 1].place;
    let best = 0;
    let bestDistance = Infinity;
    remaining.forEach((candidate, index) => {
      const distance = haversine(last.latitude, last.longitude, candidate.place.latitude, candidate.place.longitude);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    ordered.push(remaining.splice(best, 1)[0]);
  }
  return ordered;
}

function nearest(pool: Candidate[], to: Candidate | undefined, used: Set<string>): Candidate | undefined {
  const available = pool.filter((candidate) => !used.has(candidate.id));
  if (!available.length) return undefined;
  if (!to) return available[0];
  return available.reduce((best, candidate) =>
    haversine(to.place.latitude, to.place.longitude, candidate.place.latitude, candidate.place.longitude) <
    haversine(to.place.latitude, to.place.longitude, best.place.latitude, best.place.longitude)
      ? candidate
      : best,
  );
}

function toActivity(candidate: Candidate, startTime: string, rainAlternative: string | null): PlannedActivity {
  const { place } = candidate;
  const duration = DURATION[place.category] ?? 60;
  return {
    candidateId: candidate.id,
    name: place.name,
    description: place.description ?? null,
    category: candidate.group === "gem" ? "hidden_gem" : place.category,
    timeSlot: slotForTime(startTime),
    startTime,
    endTime: addMinutes(startTime, duration),
    durationMinutes: duration,
    estimatedCost: null,
    recommendedVisitTime: null,
    reasonToVisit: candidate.group === "gem" ? "A lesser-known spot: it is mapped locally but has no Wikipedia entry." : null,
    rainAlternative: rainAlternative && !INDOOR.has(place.category) ? rainAlternative : null,
  };
}

export function planDayWithRules(context: PlanningContext, slot: DaySlot, used: Set<string>): PlannedDay {
  const destination = context.destinations[slot.destinationIndex];
  const { trip } = context;
  const interests = trip.preference?.interests ?? [];
  const preferredCategories = new Set(interests.flatMap((interest) => INTEREST_CATEGORIES[interest] ?? []));
  const wantsGems = interests.includes("hidden_gems");
  const stopCount = STOPS_PER_PACE[trip.pace] ?? 4;

  const forecast = destination.weather.get(slot.date);
  const wet = forecast ? isWetDay(forecast) : false;

  const attractions = destination.candidates.filter((candidate) => candidate.group === "attraction" && !used.has(candidate.id));
  const gems = destination.candidates.filter((candidate) => candidate.group === "gem" && !used.has(candidate.id));
  const restaurants = destination.candidates.filter((candidate) => candidate.group === "restaurant");

  // Stable sort: interest matches first, and indoor places first on wet days. Input is already ranked.
  const weight = (candidate: Candidate) => (preferredCategories.has(candidate.place.category) ? 2 : 0) + (wet && INDOOR.has(candidate.place.category) ? 3 : 0);
  const ranked = [...attractions].sort((a, b) => weight(b) - weight(a));

  const gemCount = wantsGems ? Math.min(gems.length, Math.max(1, Math.floor(stopCount / 3))) : 0;
  const picks = [...ranked.slice(0, stopCount - gemCount), ...gems.slice(0, gemCount)];
  const stops = orderByProximity(picks);
  stops.forEach((candidate) => used.add(candidate.id));

  const indoorOption = destination.candidates.find((candidate) => candidate.group === "attraction" && INDOOR.has(candidate.place.category) && !stops.includes(candidate));
  const rainAlternative = wet && indoorOption ? indoorOption.place.name : null;

  const activities: PlannedActivity[] = [];
  let clock = "09:00";
  const lunchAfter = Math.min(stops.length, Math.ceil(stops.length / 2));
  stops.forEach((candidate, index) => {
    if (index === lunchAfter && index > 0) {
      const lunch = nearest(restaurants, stops[index - 1], used);
      if (lunch) {
        used.add(lunch.id);
        const start = clock < "12:30" ? "12:30" : clock;
        activities.push(toActivity(lunch, start, null));
        clock = addMinutes(start, 75);
      }
    }
    const activity = toActivity(candidate, clock, rainAlternative);
    activities.push(activity);
    clock = addMinutes(activity.endTime!, 30);
  });
  const dinner = nearest(restaurants, stops[stops.length - 1], used);
  if (dinner) {
    used.add(dinner.id);
    activities.push(toActivity(dinner, clock < "19:30" ? "19:30" : clock, null));
  }

  let weatherNote: string | null = null;
  if (forecast) {
    const rain = forecast.precipitationProbability != null ? `, ${forecast.precipitationProbability}% chance of rain` : "";
    weatherNote = `${forecast.condition}, ${Math.round(forecast.tempMin)}–${Math.round(forecast.tempMax)}°C${rain}.${
      wet ? (rainAlternative ? ` Wet weather expected — ${rainAlternative} is an indoor alternative.` : " Wet weather expected — keep the plan flexible.") : ""
    }`;
  }

  return {
    dayNumber: slot.dayNumber,
    title: `${destination.destination.name} · Day ${slot.dayNumber}`,
    summary: activities.length
      ? `${stops.length} stops around ${destination.destination.name}, ordered to keep travel short.`
      : `No mapped places were found for this day. Add activities manually or try regenerating.`,
    estimatedCost: null,
    weatherNote,
    activities,
  };
}

/** A replacement for one activity: the best unused real place of the same kind. */
export function replacementWithRules(context: PlanningContext, destinationIndex: number, group: "attraction" | "restaurant" | "gem", usedNames: Set<string>, startTime: string | null): PlannedActivity | null {
  const destination = context.destinations[destinationIndex];
  const pick = destination.candidates.find((candidate) => candidate.group === group && !usedNames.has(candidate.place.name.toLowerCase()));
  const fallback = pick ?? destination.candidates.find((candidate) => !usedNames.has(candidate.place.name.toLowerCase()));
  return fallback ? toActivity(fallback, startTime ?? "10:00", null) : null;
}
