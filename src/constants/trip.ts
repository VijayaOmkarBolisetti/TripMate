export interface Option<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

export const INTERESTS = [
  { value: "adventure", label: "Adventure" },
  { value: "nature", label: "Nature" },
  { value: "beaches", label: "Beaches" },
  { value: "mountains", label: "Mountains" },
  { value: "history", label: "Historical places" },
  { value: "spiritual", label: "Spiritual places" },
  { value: "shopping", label: "Shopping" },
  { value: "nightlife", label: "Nightlife" },
  { value: "photography", label: "Photography" },
  { value: "food", label: "Food" },
  { value: "culture", label: "Culture" },
  { value: "wildlife", label: "Wildlife" },
  { value: "relaxation", label: "Relaxation" },
  { value: "hidden_gems", label: "Hidden gems" },
] as const satisfies readonly Option[];

export const TRANSPORT_MODES = [
  { value: "own_vehicle", label: "Own vehicle" },
  { value: "rental_car", label: "Rental car" },
  { value: "rental_bike", label: "Rental bike" },
  { value: "bus", label: "Bus" },
  { value: "train", label: "Train" },
  { value: "flight", label: "Flight" },
  { value: "taxi", label: "Taxi" },
  { value: "walking", label: "Walking" },
  { value: "public_transport", label: "Public transport" },
] as const satisfies readonly Option[];

export const ACCOMMODATION_TYPES = [
  { value: "budget_hotel", label: "Budget hotel" },
  { value: "standard_hotel", label: "Standard hotel" },
  { value: "premium_hotel", label: "Premium hotel" },
  { value: "luxury_resort", label: "Luxury resort" },
  { value: "hostel", label: "Hostel" },
  { value: "homestay", label: "Homestay" },
  { value: "none", label: "No accommodation required" },
] as const satisfies readonly Option[];

export const DIETARY = [
  { value: "vegetarian", label: "Vegetarian" },
  { value: "non_vegetarian", label: "Non-vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "jain", label: "Jain" },
  { value: "halal", label: "Halal" },
  { value: "no_preference", label: "No preference" },
] as const satisfies readonly Option[];

export const BUDGET_TIERS = [
  { value: "economy", label: "Economy", hint: "Hostels, street food, public transport" },
  { value: "moderate", label: "Moderate", hint: "Comfortable hotels, a mix of dining" },
  { value: "premium", label: "Premium", hint: "Upscale stays, guided experiences" },
  { value: "luxury", label: "Luxury", hint: "Top resorts, private transfers" },
] as const satisfies readonly Option[];

export const PACES = [
  { value: "relaxed", label: "Relaxed", hint: "2–3 stops a day, long breaks" },
  { value: "balanced", label: "Balanced", hint: "3–4 stops a day" },
  { value: "packed", label: "Packed", hint: "5+ stops, early starts" },
] as const satisfies readonly Option[];

export const TRAVELLER_TYPES = [
  { value: "solo", label: "Solo" },
  { value: "couple", label: "Couple" },
  { value: "family", label: "Family" },
  { value: "group", label: "Group" },
] as const satisfies readonly Option[];

export const TRIP_STYLES = [
  { value: "leisure", label: "Leisure" },
  { value: "adventure", label: "Adventure" },
  { value: "religious", label: "Religious" },
  { value: "road_trip", label: "Road trip" },
  { value: "luxury", label: "Luxury" },
  { value: "budget", label: "Budget" },
  { value: "weekend", label: "Weekend" },
] as const satisfies readonly Option[];

export const EXPENSE_CATEGORIES = [
  { value: "FLIGHTS", label: "Flights" },
  { value: "TRAINS", label: "Trains" },
  { value: "BUSES", label: "Buses" },
  { value: "HOTELS", label: "Hotels" },
  { value: "FOOD", label: "Food" },
  { value: "ACTIVITIES", label: "Activities" },
  { value: "SHOPPING", label: "Shopping" },
  { value: "LOCAL_TRANSPORT", label: "Local transport" },
  { value: "FUEL", label: "Fuel" },
  { value: "OTHER", label: "Other" },
] as const satisfies readonly Option[];

export const MAX_TRIP_DAYS = 30;
export const MAX_DESTINATIONS = 6;

export function labelOf(options: readonly Option[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** Classifies the party from head counts. */
export function classifyTravellers(adults: number, children: number, infants: number): string {
  const total = adults + children + infants;
  if (children + infants > 0) return "family";
  if (total <= 1) return "solo";
  if (total === 2) return "couple";
  return "group";
}
