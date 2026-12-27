// Shared DTOs used by API routes, services and client components. No server-only imports here.

export type PlaceProvider = "osm" | "wikipedia" | "google";

export type PlaceCategory =
  | "attraction"
  | "museum"
  | "viewpoint"
  | "nature"
  | "beach"
  | "waterfall"
  | "temple"
  | "market"
  | "village"
  | "trail"
  | "restaurant"
  | "cafe"
  | "street_food"
  | "hotel"
  | "activity"
  | "transport"
  | "other";

export type Popularity = "popular" | "lesser_known" | "unknown";

/** A real place returned by a places provider. Every field comes from the provider, never from AI. */
export interface PlaceResult {
  provider: PlaceProvider;
  providerRef: string;
  name: string;
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  address?: string;
  description?: string;
  imageUrl?: string;
  website?: string;
  phone?: string;
  wikipediaUrl?: string;
  openingHours?: string;
  rating?: number;
  ratingCount?: number;
  priceLevel?: string;
  cuisine?: string[];
  dietary?: string[];
  stars?: number;
  accommodationType?: string;
  amenities?: string[];
  fee?: string;
  wheelchair?: string;
  popularity: Popularity;
  /** Why we classified it as popular / lesser-known. */
  popularityBasis?: string;
  distanceMeters?: number;
  mapsUrl: string;
}

export interface GeoResult {
  provider: PlaceProvider;
  providerRef: string;
  name: string;
  displayName: string;
  kind: string;
  country?: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
}

export type TravelMode = "driving" | "walking" | "cycling" | "transit";

export interface RouteLeg {
  distanceMeters: number;
  durationSeconds: number;
}

export interface RouteResult {
  mode: TravelMode;
  provider: string;
  distanceMeters: number;
  durationSeconds: number;
  legs: RouteLeg[];
  /** [lat, lng] pairs for drawing. */
  path: [number, number][];
}

export interface WeatherDay {
  date: string;
  code: number;
  condition: string;
  icon: WeatherIcon;
  tempMax: number;
  tempMin: number;
  precipitationProbability: number | null;
  precipitationMm: number | null;
  windMax: number | null;
  sunrise: string | null;
  sunset: string | null;
  severe: boolean;
}

export type WeatherIcon = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";

export interface WeatherReport {
  provider: string;
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  /** True when the provider failed and this is a previously stored snapshot. */
  stale: boolean;
  current: {
    time: string;
    temperature: number;
    apparentTemperature: number | null;
    humidity: number | null;
    windSpeed: number | null;
    code: number;
    condition: string;
    icon: WeatherIcon;
    isDay: boolean;
  } | null;
  daily: WeatherDay[];
  /** Last date covered by the forecast (provider horizon). */
  horizonEnd: string | null;
  warningsSupported: boolean;
}

export interface CurrencyQuote {
  base: string;
  quote: string;
  rate: number;
  /** Date the provider says the rate applies to (YYYY-MM-DD). */
  rateDate: string;
  fetchedAt: string;
  source: string;
  /** True when served from our stored copy because the provider could not be reached. */
  stale: boolean;
  historical: boolean;
}

export type SourceStatus = "VERIFIED" | "UNVERIFIED" | "USER";
export type TimeSlot = "MORNING" | "AFTERNOON" | "EVENING";

export interface ActivityDTO {
  id: string;
  dayId: string;
  order: number;
  timeSlot: TimeSlot;
  name: string;
  description: string | null;
  category: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  estimatedCost: number | null;
  currency: string | null;
  recommendedVisitTime: string | null;
  reasonToVisit: string | null;
  rainAlternative: string | null;
  sourceStatus: SourceStatus;
  isUserModified: boolean;
  travelMode: string | null;
  travelMeters: number | null;
  travelSeconds: number | null;
  travelSource: string | null;
  imageUrl: string | null;
  wikipediaUrl: string | null;
  website: string | null;
  openingHours: string | null;
}

export interface DayDTO {
  id: string;
  dayNumber: number;
  date: string;
  title: string;
  summary: string | null;
  estimatedCost: number | null;
  weatherNote: string | null;
  userModified: boolean;
  destinationId: string | null;
  activities: ActivityDTO[];
}

export interface DestinationDTO {
  id: string;
  order: number;
  name: string;
  displayName: string;
  country: string | null;
  countryCode: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
  currency: string | null;
}

export interface TripPreferenceDTO {
  interests: string[];
  transportModes: string[];
  accommodationTypes: string[];
  dietary: string[];
  allergies: string | null;
  notes: string | null;
}

export type TripPhase = "draft" | "upcoming" | "ongoing" | "completed";

export interface TripSummaryDTO {
  id: string;
  title: string;
  status: "DRAFT" | "PLANNED";
  phase: TripPhase;
  startDate: string;
  endDate: string;
  totalDays: number;
  budgetTotal: number;
  currency: string;
  travellerType: string;
  travellerCount: number;
  coverImageUrl: string | null;
  destinations: { name: string; country: string | null }[];
  generationSource: string | null;
  updatedAt: string;
}

export interface TripDTO extends TripSummaryDTO {
  startLocationName: string | null;
  startLatitude: number | null;
  startLongitude: number | null;
  flexibleDates: boolean;
  budgetTier: string;
  pace: string;
  overview: string | null;
  summary: string | null;
  generatedAt: string | null;
  travellers: { adults: number; children: number; infants: number };
  destinationList: DestinationDTO[];
  preference: TripPreferenceDTO | null;
  days: DayDTO[];
  share: { token: string; createdAt: string } | null;
  readOnly: boolean;
}

export type ExpenseCategory =
  | "FLIGHTS"
  | "TRAINS"
  | "BUSES"
  | "HOTELS"
  | "FOOD"
  | "ACTIVITIES"
  | "SHOPPING"
  | "LOCAL_TRANSPORT"
  | "FUEL"
  | "OTHER";

export interface ExpenseDTO {
  id: string;
  kind: "PLANNED" | "ACTUAL";
  category: ExpenseCategory;
  description: string;
  amount: number;
  currency: string;
  baseAmount: number;
  baseCurrency: string;
  exchangeRate: number;
  rateSource: string | null;
  rateDate: string | null;
  spentOn: string;
}

export interface BudgetSummaryDTO {
  currency: string;
  planned: number;
  /** Sum of AI activity estimates plus user-entered planned expenses. */
  estimated: number;
  actual: number;
  remaining: number;
  perPersonActual: number;
  perPersonPlanned: number;
  travellerCount: number;
  byCategory: { category: ExpenseCategory; planned: number; actual: number }[];
  byDay: { date: string; actual: number }[];
  warning: "none" | "near" | "over";
  expenses: ExpenseDTO[];
}

export interface ChecklistItemDTO {
  id: string;
  category: string;
  label: string;
  note: string | null;
  checked: boolean;
  isCustom: boolean;
  order: number;
}

export interface SavedPlaceDTO {
  id: string;
  kind: string;
  name: string;
  displayName: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  imageUrl: string | null;
  refKey: string;
  note: string | null;
  createdAt: string;
}

export interface TransportOption {
  mode: string;
  label: string;
  available: boolean;
  /** Straight-line or routed distance, with `distanceBasis` saying which. */
  distanceMeters: number | null;
  distanceBasis: "routed" | "straight_line" | null;
  durationSeconds: number | null;
  durationBasis: "routed" | "rough_estimate" | null;
  note: string;
  providers: { name: string; url: string }[];
}
