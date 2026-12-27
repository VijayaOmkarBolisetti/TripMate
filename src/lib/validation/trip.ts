import { z } from "zod";
import { MAX_DESTINATIONS, MAX_TRIP_DAYS } from "@/constants/trip";
import { daysInclusive, ISO_DATE } from "@/lib/dates";

const isoDate = z.string().regex(ISO_DATE, "Use the format YYYY-MM-DD");
const currencyCode = z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code");
const tags = z.array(z.string().trim().min(1).max(40)).max(20);

export const destinationInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  displayName: z.string().trim().min(1).max(240),
  country: z.string().trim().max(80).nullish(),
  countryCode: z.string().trim().length(2).nullish(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  provider: z.string().max(20).nullish(),
  providerRef: z.string().max(200).nullish(),
});

export const startLocationSchema = z.object({
  name: z.string().trim().min(1).max(240),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
});

const tripFields = z.object({
  title: z.string().trim().max(120).optional(),
  startLocation: startLocationSchema.nullish(),
  destinations: z.array(destinationInputSchema).min(1, "Add at least one destination").max(MAX_DESTINATIONS, `Up to ${MAX_DESTINATIONS} destinations per trip`),
  startDate: isoDate,
  endDate: isoDate,
  flexibleDates: z.boolean().default(false),
  adults: z.number().int().min(1, "At least one adult is required").max(30),
  children: z.number().int().min(0).max(30).default(0),
  infants: z.number().int().min(0).max(10).default(0),
  budgetTotal: z.number().positive("Enter a budget greater than zero").max(1_000_000_000),
  currency: currencyCode,
  budgetTier: z.enum(["economy", "moderate", "premium", "luxury"]).default("moderate"),
  pace: z.enum(["relaxed", "balanced", "packed"]).default("balanced"),
  interests: tags.default([]),
  transportModes: tags.default([]),
  accommodationTypes: tags.default([]),
  dietary: tags.default([]),
  allergies: z.string().trim().max(500).nullish(),
  notes: z.string().trim().max(1000).nullish(),
});

function checkDates(value: { startDate?: string; endDate?: string }, ctx: z.RefinementCtx) {
  if (!value.startDate || !value.endDate) return;
  if (value.endDate < value.startDate) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date cannot be before the start date" });
    return;
  }
  if (daysInclusive(value.startDate, value.endDate) > MAX_TRIP_DAYS) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: `Trips can be up to ${MAX_TRIP_DAYS} days long` });
  }
}

export const tripInputSchema = tripFields.superRefine(checkDates);
export type TripInput = z.infer<typeof tripInputSchema>;
export type TripFormValues = z.input<typeof tripInputSchema>;

export const tripUpdateSchema = tripFields
  .partial()
  .extend({ title: z.string().trim().min(1).max(120).optional(), status: z.enum(["DRAFT", "PLANNED"]).optional() })
  .superRefine(checkDates);
export type TripUpdate = z.infer<typeof tripUpdateSchema>;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24h time, e.g. 14:30");

export const activityInputSchema = z.object({
  dayId: z.uuid(),
  name: z.string().trim().min(1, "Give the activity a name").max(160),
  description: z.string().trim().max(1000).nullish(),
  category: z.string().trim().min(1).max(40).default("activity"),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  address: z.string().trim().max(300).nullish(),
  startTime: hhmm.nullish(),
  endTime: hhmm.nullish(),
  durationMinutes: z.number().int().min(0).max(1440).nullish(),
  estimatedCost: z.number().min(0).max(100_000_000).nullish(),
  /** Set when the activity was picked from a provider result (map / explorer), so it is stored as verified. */
  place: z
    .object({
      provider: z.enum(["osm", "wikipedia", "google"]),
      providerRef: z.string().min(1).max(200),
      imageUrl: z.string().url().nullish(),
      website: z.string().url().nullish(),
      wikipediaUrl: z.string().url().nullish(),
      openingHours: z.string().max(500).nullish(),
    })
    .nullish(),
});
export type ActivityInput = z.infer<typeof activityInputSchema>;

export const activityUpdateSchema = activityInputSchema.omit({ dayId: true, place: true }).partial().extend({ dayId: z.uuid().optional() });

export const reorderSchema = z.object({
  /** New order of activity ids for each affected day. Activities may move between days. */
  days: z.array(z.object({ dayId: z.uuid(), activityIds: z.array(z.uuid()).max(40) })).min(1).max(31),
});

export const generateSchema = z.object({
  /** Keep days the user has edited (default) or rebuild everything. */
  keepEdited: z.boolean().default(true),
  pace: z.enum(["relaxed", "balanced", "packed"]).optional(),
});

export const expenseInputSchema = z.object({
  kind: z.enum(["PLANNED", "ACTUAL"]).default("ACTUAL"),
  category: z.enum(["FLIGHTS", "TRAINS", "BUSES", "HOTELS", "FOOD", "ACTIVITIES", "SHOPPING", "LOCAL_TRANSPORT", "FUEL", "OTHER"]),
  description: z.string().trim().min(1, "Add a short description").max(200),
  amount: z.number().positive("Enter an amount greater than zero").max(1_000_000_000),
  currency: currencyCode,
  spentOn: isoDate,
});
export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export const checklistItemInputSchema = z.object({
  category: z.string().trim().min(1).max(40).default("Other"),
  label: z.string().trim().min(1, "Describe the item").max(160),
});

export const checklistItemUpdateSchema = z.object({
  checked: z.boolean().optional(),
  label: z.string().trim().min(1).max(160).optional(),
});

export const savedPlaceInputSchema = z.object({
  kind: z.enum(["destination", "place"]).default("destination"),
  name: z.string().trim().min(1).max(160),
  displayName: z.string().trim().max(240).nullish(),
  country: z.string().trim().max(80).nullish(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  imageUrl: z.string().url().nullish(),
  refKey: z.string().trim().min(1).max(220),
  note: z.string().trim().max(300).nullish(),
});
