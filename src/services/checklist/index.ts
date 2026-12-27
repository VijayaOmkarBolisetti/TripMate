import "server-only";
import { addDays } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { forecastForDates, getWeather, isWetDay } from "@/services/weather";
import { getOwnedTrip, toTripDTO } from "@/services/trips";
import type { ChecklistItemDTO, TripDTO } from "@/types";

interface Suggestion {
  category: string;
  label: string;
  note?: string;
}

interface WeatherHints {
  wet: boolean;
  hot: boolean;
  cold: boolean;
  known: boolean;
}

async function weatherHints(trip: TripDTO): Promise<WeatherHints> {
  const first = trip.destinationList[0];
  if (!first) return { wet: false, hot: false, cold: false, known: false };
  try {
    const report = await getWeather(first.latitude, first.longitude);
    const dates = Array.from({ length: trip.totalDays }, (_, index) => addDays(trip.startDate, index));
    const days = [...forecastForDates(report, dates).values()];
    if (!days.length) return { wet: false, hot: false, cold: false, known: false };
    return { wet: days.some(isWetDay), hot: days.some((day) => day.tempMax >= 30), cold: days.some((day) => day.tempMin <= 10), known: true };
  } catch {
    return { wet: false, hot: false, cold: false, known: false };
  }
}

/** Rule-based packing and document suggestions from trip type, length, destination and forecast. */
export function buildSuggestions(trip: TripDTO, weather: WeatherHints): Suggestion[] {
  const interests = new Set(trip.preference?.interests ?? []);
  const modes = new Set(trip.preference?.transportModes ?? []);
  const countries = [...new Set(trip.destinationList.map((destination) => destination.country).filter(Boolean))] as string[];
  // We do not know the traveller's nationality; a different destination currency is our hint for a border crossing.
  const international = trip.destinationList.some((destination) => destination.currency && destination.currency !== trip.currency) || countries.length > 1;
  const kids = trip.travellers.children + trip.travellers.infants > 0;
  const where = countries.join(", ") || "your destination";
  const items: Suggestion[] = [];
  const add = (category: string, label: string, note?: string) => items.push({ category, label, note });

  add("Documents", "Government photo ID for every traveller");
  if (international) {
    add("Documents", "Passport", `Many countries require at least 6 months' validity beyond your return date. Check the official rule for ${where}.`);
    add("Documents", "Visa or entry permit", `Entry rules depend on your nationality and change often. Confirm on the official immigration website or embassy of ${where} — this app cannot confirm eligibility.`);
    add("Documents", "Travel insurance policy", "Carry the policy number and the insurer's emergency phone number.");
    add("Money", `Local currency or a forex card for ${where}`);
    add("Money", "Tell your bank about international card use");
    add("Electronics", "Travel plug adapter", "Check the plug type used at your destination.");
  } else {
    add("Documents", "Travel insurance (optional)", "Worth considering for longer or adventure trips.");
  }
  add("Documents", "Tickets and booking confirmations", "Keep offline copies on your phone.");
  if (!(trip.preference?.accommodationTypes ?? []).includes("none")) add("Documents", "Hotel / stay confirmation");
  if (modes.has("own_vehicle") || modes.has("rental_car") || modes.has("rental_bike")) {
    add("Documents", "Driving licence", international ? "An International Driving Permit may be required abroad — check before you go." : undefined);
    if (modes.has("own_vehicle")) add("Documents", "Vehicle registration, insurance and pollution certificate");
  }
  add("Documents", "Emergency contacts written down");

  add("Money", "Cash for small purchases");
  add("Money", "Debit / credit cards");

  add("Health", "Regular prescription medicines", "Carry enough for the whole trip plus a couple of spare days, with the prescription.");
  add("Health", "Basic first-aid kit", "Plasters, pain relief, antiseptic, motion-sickness tablets.");
  add("Health", "Hand sanitiser");
  if (weather.hot || interests.has("beaches")) add("Health", "Sunscreen");
  if (interests.has("nature") || interests.has("wildlife") || interests.has("adventure")) add("Health", "Insect repellent");

  const outfits = Math.min(trip.totalDays, 7);
  add("Clothing", `Clothes for ${outfits} ${outfits === 1 ? "day" : "days"}${trip.totalDays > 7 ? " (plan to do laundry)" : ""}`);
  add("Clothing", "Comfortable walking shoes");
  add("Clothing", "Sleepwear and underwear");
  if (weather.wet) add("Clothing", "Rain jacket or compact umbrella", "Rain is in the forecast for your dates.");
  if (weather.cold || interests.has("mountains")) add("Clothing", "Warm layers", weather.cold ? "Temperatures at or below 10°C are forecast." : "Mountain weather changes quickly.");
  if (weather.hot) add("Clothing", "Hat and sunglasses", "Highs of 30°C or more are forecast.");
  if (interests.has("beaches")) add("Clothing", "Swimwear and a quick-dry towel");
  if (interests.has("spiritual")) add("Clothing", "Modest clothing for places of worship", "Many sites ask for covered shoulders and knees.");
  if (interests.has("adventure") || interests.has("mountains")) add("Clothing", "Sturdy trekking shoes");
  if (!weather.known) add("Clothing", "Check the forecast a few days before you leave", "Your dates are beyond the forecast range right now.");

  add("Electronics", "Phone and charger");
  add("Electronics", "Power bank");
  if (interests.has("photography")) add("Electronics", "Camera, spare battery and memory cards");
  add("Electronics", "Offline maps downloaded");

  add("Essentials", "Toiletries");
  add("Essentials", "Reusable water bottle");
  add("Essentials", "Day bag or small backpack");
  if (kids) {
    add("Family", "Snacks and entertainment for children");
    add("Family", "Children's medicines and ID / birth certificate copies");
    if (trip.travellers.infants > 0) add("Family", "Nappies, wipes, feeding supplies and a carrier");
  }
  if (modes.has("own_vehicle")) {
    add("Road trip", "Spare tyre, jack and basic tool kit");
    add("Road trip", "Check tyre pressure, fluids and fuel before leaving");
  }
  return items;
}

const toDTO = (item: { id: string; category: string; label: string; note: string | null; checked: boolean; isCustom: boolean; order: number }): ChecklistItemDTO => ({
  id: item.id,
  category: item.category,
  label: item.label,
  note: item.note,
  checked: item.checked,
  isCustom: item.isCustom,
  order: item.order,
});

/** Returns the trip's checklist, creating it from suggestions on first access. */
export async function getChecklist(userId: string, tripId: string): Promise<ChecklistItemDTO[]> {
  const trip = toTripDTO(await getOwnedTrip(userId, tripId));
  const existing = await prisma.travelChecklist.findUnique({ where: { tripId }, include: { items: { orderBy: { order: "asc" } } } });
  if (existing) return existing.items.map(toDTO);

  const suggestions = buildSuggestions(trip, await weatherHints(trip));
  const created = await prisma.travelChecklist.create({
    data: { tripId, items: { create: suggestions.map((item, order) => ({ category: item.category, label: item.label, note: item.note ?? null, order })) } },
    include: { items: { orderBy: { order: "asc" } } },
  });
  return created.items.map(toDTO);
}

/** Rebuilds the suggested items for the current trip details. Custom items and ticks on matching labels are kept. */
export async function refreshChecklist(userId: string, tripId: string): Promise<ChecklistItemDTO[]> {
  const trip = toTripDTO(await getOwnedTrip(userId, tripId));
  const checklist = await prisma.travelChecklist.upsert({ where: { tripId }, update: {}, create: { tripId }, include: { items: true } });
  const checked = new Set(checklist.items.filter((item) => item.checked).map((item) => item.label));
  const suggestions = buildSuggestions(trip, await weatherHints(trip));
  const custom = checklist.items.filter((item) => item.isCustom);
  await prisma.$transaction([
    prisma.checklistItem.deleteMany({ where: { checklistId: checklist.id, isCustom: false } }),
    prisma.checklistItem.createMany({
      data: suggestions.map((item, order) => ({ checklistId: checklist.id, category: item.category, label: item.label, note: item.note ?? null, order, checked: checked.has(item.label) })),
    }),
    ...custom.map((item, index) => prisma.checklistItem.update({ where: { id: item.id }, data: { order: suggestions.length + index } })),
  ]);
  const items = await prisma.checklistItem.findMany({ where: { checklistId: checklist.id }, orderBy: { order: "asc" } });
  return items.map(toDTO);
}
