import "server-only";
import { z } from "zod";
import { labelOf, ACCOMMODATION_TYPES, DIETARY, INTERESTS, TRANSPORT_MODES } from "@/constants/trip";
import { generateStructured } from "@/services/ai/provider";
import { isWetDay } from "@/services/weather";
import { findCandidate, normalizeTime, slotForTime, type Candidate, type DaySlot, type DestinationContext, type PlannedActivity, type PlannedDay, type PlanningContext } from "@/services/itinerary/context";
import type { AiProviderName } from "@/lib/env";

const text = z.string().trim();
const optionalText = z.preprocess((value) => (typeof value === "string" && value.trim() ? value.trim() : null), z.string().nullable());
const optionalNumber = z.preprocess((value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null), z.number().nullable());

const aiActivitySchema = z.object({
  candidateId: optionalText,
  name: text.min(1).max(160),
  description: optionalText,
  category: z.preprocess((value) => (typeof value === "string" && value.trim() ? value.trim().toLowerCase() : "attraction"), z.string()),
  startTime: optionalText,
  endTime: optionalText,
  durationMinutes: optionalNumber,
  estimatedCost: optionalNumber,
  recommendedVisitTime: optionalText,
  reasonToVisit: optionalText,
  rainAlternative: optionalText,
});

const aiDaySchema = z.object({
  dayNumber: z.coerce.number().int().min(1),
  title: text.min(1).max(120),
  summary: optionalText,
  estimatedCost: optionalNumber,
  weatherNote: optionalText,
  activities: z.array(aiActivitySchema).max(14),
});

const aiPlanSchema = z.object({
  overview: optionalText,
  summary: optionalText,
  days: z.array(aiDaySchema).min(1),
});

const SYSTEM = `You are TripMate AI, an expert travel planner. You organise real places into a practical day-by-day itinerary.

Hard rules:
- Choose places from the CANDIDATES list and reference them by their id in "candidateId". Copy the candidate's name exactly.
- You may add at most one place per day that is not in the list (set "candidateId" to null) and only if you are confident it exists. It will be checked against a map database and shown as "unverified" if not found.
- Never output coordinates, addresses, phone numbers, opening hours, ticket availability or hotel prices. You do not know them.
- "estimatedCost" is your rough estimate for the whole travelling party in the trip currency (entry fees or a typical meal). Use 0 for free places and null when you cannot estimate. These are shown to the user as estimates.
- Times are suggested local times in 24h "HH:mm". Keep days realistic: account for travel between stops, a lunch and a dinner stop when restaurant candidates exist, and the requested pace.
- Do not repeat a place on different days. Group places that are close to each other on the same day (distances from the centre are given).
- Respect dietary needs when choosing restaurants, and the interests, budget level and party (children, infants) when choosing activities.
- When a day's forecast is wet or severe, prefer indoor candidates and give each outdoor activity a "rainAlternative": the full name of an indoor candidate, written out in words (for example "Napier Museum"). Never put a candidate id such as "A25" there.
- Write concisely and factually. Do not invent facts about a place that are not in its description.

Reply with a single JSON object only, matching this TypeScript type:
{
  "overview": string,            // 2-3 sentences about the destination(s)
  "summary": string,             // 2-3 sentences describing the shape of this trip
  "days": [{
    "dayNumber": number,
    "title": string,             // short theme for the day
    "summary": string,
    "estimatedCost": number|null,// total for the day, whole party, trip currency
    "weatherNote": string|null,
    "activities": [{
      "candidateId": string|null,
      "name": string,
      "description": string,     // one or two sentences
      "category": "attraction"|"museum"|"viewpoint"|"nature"|"beach"|"waterfall"|"temple"|"market"|"trail"|"hidden_gem"|"restaurant"|"cafe"|"street_food"|"activity",
      "startTime": "HH:mm",
      "endTime": "HH:mm",
      "durationMinutes": number,
      "estimatedCost": number|null,
      "recommendedVisitTime": string|null, // e.g. "Early morning for soft light"
      "reasonToVisit": string|null,
      "rainAlternative": string|null       // a place NAME, never an id
    }]
  }]
}`;

function candidateLine(candidate: Candidate): string {
  const { place } = candidate;
  const bits = [
    candidate.id,
    place.name,
    candidate.group === "gem" ? `hidden_gem/${place.category}` : place.category,
    place.popularity === "popular" ? "well-known" : place.popularity === "lesser_known" ? "lesser-known" : "",
    place.distanceMeters != null ? `${(place.distanceMeters / 1000).toFixed(1)}km from centre` : "",
    place.cuisine?.length ? `cuisine: ${place.cuisine.slice(0, 3).join("/")}` : "",
    place.dietary?.length ? `diet: ${place.dietary.join("/")}` : "",
    place.rating ? `rated ${place.rating}` : "",
    place.fee ?? "",
    place.description ? place.description.replace(/\s+/g, " ").slice(0, 140) : "",
  ];
  return bits.filter(Boolean).join(" | ");
}

function tripBrief(context: PlanningContext): string {
  const { trip } = context;
  const pref = trip.preference;
  const people = trip.travellers.adults + trip.travellers.children + trip.travellers.infants;
  const perDay = trip.totalDays ? Math.round(trip.budgetTotal / trip.totalDays) : trip.budgetTotal;
  const list = (values: string[] | undefined, options: Parameters<typeof labelOf>[0]) => (values?.length ? values.map((value) => labelOf(options, value)).join(", ") : "none stated");
  return [
    `Trip: ${trip.title}`,
    `Starting from: ${trip.startLocationName ?? "not stated"}`,
    `Destinations in order: ${trip.destinationList.map((destination) => destination.displayName).join(" → ")}`,
    `Dates: ${trip.startDate} to ${trip.endDate} (${trip.totalDays} days)`,
    `Party: ${trip.travellers.adults} adults, ${trip.travellers.children} children, ${trip.travellers.infants} infants (${trip.travellerType}, ${people} people)`,
    `Budget: ${trip.budgetTotal} ${trip.currency} total for the whole party (about ${perDay} ${trip.currency} per day), level: ${trip.budgetTier}`,
    `Pace: ${trip.pace} (${trip.pace === "relaxed" ? "2-3" : trip.pace === "packed" ? "5-6" : "3-4"} sights per day plus meals)`,
    `Interests: ${list(pref?.interests, INTERESTS)}`,
    `Getting around: ${list(pref?.transportModes, TRANSPORT_MODES)}`,
    `Accommodation: ${list(pref?.accommodationTypes, ACCOMMODATION_TYPES)}`,
    `Food: ${list(pref?.dietary, DIETARY)}${pref?.allergies ? `; allergies / requirements: ${pref.allergies}` : ""}`,
    pref?.notes ? `Other notes from the traveller: ${pref.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function destinationBlock(destination: DestinationContext, slots: DaySlot[], excludeIds: Set<string>): string {
  const lines = destination.candidates.filter((candidate) => !excludeIds.has(candidate.id)).map(candidateLine);
  const weather = slots
    .map((slot) => {
      const day = destination.weather.get(slot.date);
      if (!day) return `Day ${slot.dayNumber} (${slot.date}): no forecast available (outside forecast range)`;
      return `Day ${slot.dayNumber} (${slot.date}): ${day.condition}, ${Math.round(day.tempMin)}-${Math.round(day.tempMax)}°C, rain ${day.precipitationProbability ?? "?"}%${isWetDay(day) ? " — WET DAY" : ""}`;
    })
    .join("\n");
  return `### ${destination.destination.displayName} — days ${slots.map((slot) => slot.dayNumber).join(", ")}\nForecast:\n${weather}\nCANDIDATES (id | name | type | notes):\n${lines.join("\n") || "(none found — suggest well-known places by name with candidateId null)"}`;
}

function toPlannedDay(day: z.infer<typeof aiDaySchema>): PlannedDay {
  const activities: PlannedActivity[] = day.activities.map((activity) => {
    const startTime = normalizeTime(activity.startTime);
    return {
      candidateId: activity.candidateId,
      name: activity.name,
      description: activity.description,
      category: activity.category,
      timeSlot: slotForTime(startTime),
      startTime,
      endTime: normalizeTime(activity.endTime),
      durationMinutes: activity.durationMinutes != null ? Math.round(Math.min(activity.durationMinutes, 720)) : null,
      estimatedCost: activity.estimatedCost,
      recommendedVisitTime: activity.recommendedVisitTime,
      reasonToVisit: activity.reasonToVisit,
      rainAlternative: activity.rainAlternative,
    };
  });
  return { dayNumber: day.dayNumber, title: day.title, summary: day.summary, estimatedCost: day.estimatedCost, weatherNote: day.weatherNote, activities };
}

/**
 * Models sometimes answer "rainAlternative" with a candidate id ("A25") instead of the place name.
 * Ids are internal and mean nothing to a traveller, so swap them for the name, or drop the hint.
 */
function readableRainAlternative(context: PlanningContext, value: string | null): string | null {
  if (!value) return null;
  const named = value.replace(/\b[A-Z]\d{1,3}\b/g, (id) => {
    const name = findCandidate(context, id)?.place.name;
    if (!name) return id;
    return value.toLowerCase().includes(name.toLowerCase()) ? "" : name;
  });
  const tidy = named.replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s{2,}/g, " ").replace(/^[\s,;:-]+|[\s,;:-]+$/g, "");
  return tidy && !/^[A-Z]\d{1,3}$/.test(tidy) ? tidy : null;
}

function withReadableRainAlternatives(context: PlanningContext, day: PlannedDay): PlannedDay {
  return { ...day, activities: day.activities.map((activity) => ({ ...activity, rainAlternative: readableRainAlternative(context, activity.rainAlternative) })) };
}

export interface AiPlanResult {
  provider: AiProviderName;
  overview: string | null;
  summary: string | null;
  days: PlannedDay[];
}

/**
 * Plans the given day slots with the configured model.
 * `usedCandidateIds` / `usedNames` are places already scheduled on other days and must not be repeated.
 */
export async function planDaysWithAi(context: PlanningContext, slots: DaySlot[], usedCandidateIds: Set<string>, usedNames: string[]): Promise<AiPlanResult> {
  const byDestination = new Map<number, DaySlot[]>();
  for (const slot of slots) byDestination.set(slot.destinationIndex, [...(byDestination.get(slot.destinationIndex) ?? []), slot]);

  const blocks = [...byDestination.entries()].map(([index, destinationSlots]) => destinationBlock(context.destinations[index], destinationSlots, usedCandidateIds));
  const prompt = [
    tripBrief(context),
    "",
    `Plan exactly these days: ${slots.map((slot) => `Day ${slot.dayNumber} (${slot.date})`).join(", ")}.`,
    usedNames.length ? `Already scheduled on other days — do not use again: ${usedNames.slice(0, 80).join("; ")}.` : "",
    "",
    ...blocks,
  ]
    .filter((line) => line !== "")
    .join("\n");

  const { data, provider } = await generateStructured({ system: SYSTEM, prompt, schema: aiPlanSchema, maxTokens: 16_000 });
  const wanted = new Set(slots.map((slot) => slot.dayNumber));
  const days = data.days.filter((day) => wanted.has(day.dayNumber)).map(toPlannedDay).map((day) => withReadableRainAlternatives(context, day));
  if (!days.length) throw new Error("Model returned no usable days");
  return { provider, overview: data.overview, summary: data.summary, days };
}

const replacementSchema = z.object({ activity: aiActivitySchema });

/** Asks the model for one alternative activity for a given slot. */
export async function replaceActivityWithAi(
  context: PlanningContext,
  slot: DaySlot,
  current: { name: string; category: string; startTime: string | null; endTime: string | null },
  usedNames: string[],
): Promise<{ provider: AiProviderName; activity: PlannedActivity }> {
  const destination = context.destinations[slot.destinationIndex];
  const lowered = new Set(usedNames.map((name) => name.toLowerCase()));
  const lines = destination.candidates.filter((candidate) => !lowered.has(candidate.place.name.toLowerCase())).map(candidateLine);
  const prompt = [
    tripBrief(context),
    "",
    `Replace one activity on Day ${slot.dayNumber} (${slot.date}) in ${destination.destination.displayName}.`,
    `Current activity to replace: "${current.name}" (${current.category}), ${current.startTime ?? "?"}–${current.endTime ?? "?"}.`,
    `Suggest ONE different place of a similar kind that fits the same time window. Do not use: ${usedNames.slice(0, 80).join("; ")}.`,
    `Reply as {"activity": { ...same activity fields as in the schema... }}.`,
    "",
    `CANDIDATES (id | name | type | notes):\n${lines.join("\n") || "(none found)"}`,
  ].join("\n");
  const { data, provider } = await generateStructured({ system: SYSTEM, prompt, schema: replacementSchema, maxTokens: 4000 });
  const planned = withReadableRainAlternatives(context, toPlannedDay({ dayNumber: slot.dayNumber, title: "x", summary: null, estimatedCost: null, weatherNote: null, activities: [data.activity] }));
  return { provider, activity: planned.activities[0] };
}
