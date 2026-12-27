"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, Bike, Bus, CalendarDays, Camera, Car, Church, Footprints, Gem, GripVertical, Landmark, Loader2, MapPin, Moon, Mountain, Palmtree, PawPrint, Plane, ShoppingBag, Sparkles, TentTree,
  TrainFront, Trees, Umbrella, UtensilsCrossed, X, CarTaxiFront, TramFront, Theater,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { DestinationSearch } from "@/components/common/destination-search";
import { ChipGroup, Counter, FieldError, OptionCards, StepHeading, SummaryRow } from "@/components/trip/wizard-fields";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES, currencyForCountry, formatMoney } from "@/constants/currencies";
import { ACCOMMODATION_TYPES, BUDGET_TIERS, classifyTravellers, DIETARY, INTERESTS, labelOf, MAX_DESTINATIONS, MAX_TRIP_DAYS, PACES, TRANSPORT_MODES, TRAVELLER_TYPES } from "@/constants/trip";
import { usePlaceFromQuery } from "@/hooks/use-place-from-query";
import { api, errorMessage } from "@/lib/client/api";
import { daysInclusive, formatDate, isoToLocalDate, localISODate } from "@/lib/dates";
import { tripInputSchema, type TripFormValues } from "@/lib/validation/trip";
import { cn } from "@/lib/utils";
import type { GeoResult, TripDTO } from "@/types";

const STEPS = ["Destination", "Dates", "Travellers", "Budget", "Interests", "Transport", "Stay", "Food", "Review"] as const;
const DRAFT_KEY = "tripmate:wizard-draft:v1";

const INTEREST_ICONS = {
  adventure: TentTree, nature: Trees, beaches: Umbrella, mountains: Mountain, history: Landmark, spiritual: Church, shopping: ShoppingBag, nightlife: Moon,
  photography: Camera, food: UtensilsCrossed, culture: Theater, wildlife: PawPrint, relaxation: Palmtree, hidden_gems: Gem,
} as const;

const TRANSPORT_ICONS = {
  own_vehicle: Car, rental_car: Car, rental_bike: Bike, bus: Bus, train: TrainFront, flight: Plane, taxi: CarTaxiFront, walking: Footprints, public_transport: TramFront,
} as const;

type Values = TripFormValues & { adults: number; children: number; infants: number; interests: string[]; transportModes: string[]; accommodationTypes: string[]; dietary: string[] };

const EMPTY: Values = {
  title: "",
  startLocation: null,
  destinations: [],
  startDate: "",
  endDate: "",
  flexibleDates: false,
  adults: 2,
  children: 0,
  infants: 0,
  budgetTotal: 0,
  currency: "INR",
  budgetTier: "moderate",
  pace: "balanced",
  interests: [],
  transportModes: [],
  accommodationTypes: [],
  dietary: [],
  allergies: "",
  notes: "",
};

function fromTrip(trip: TripDTO): Values {
  return {
    title: trip.title,
    startLocation: trip.startLocationName ? { name: trip.startLocationName, latitude: trip.startLatitude, longitude: trip.startLongitude } : null,
    destinations: trip.destinationList.map((destination) => ({
      name: destination.name,
      displayName: destination.displayName,
      country: destination.country,
      countryCode: destination.countryCode,
      latitude: destination.latitude,
      longitude: destination.longitude,
    })),
    startDate: trip.startDate,
    endDate: trip.endDate,
    flexibleDates: trip.flexibleDates,
    adults: trip.travellers.adults,
    children: trip.travellers.children,
    infants: trip.travellers.infants,
    budgetTotal: trip.budgetTotal,
    currency: trip.currency,
    budgetTier: trip.budgetTier as Values["budgetTier"],
    pace: trip.pace as Values["pace"],
    interests: trip.preference?.interests ?? [],
    transportModes: trip.preference?.transportModes ?? [],
    accommodationTypes: trip.preference?.accommodationTypes ?? [],
    dietary: trip.preference?.dietary ?? [],
    allergies: trip.preference?.allergies ?? "",
    notes: trip.preference?.notes ?? "",
  };
}

/** Validation for a single step; returns an error message or null. */
function validateStep(step: number, values: Values): string | null {
  switch (step) {
    case 0:
      return values.destinations.length ? null : "Add at least one destination to continue.";
    case 1: {
      if (!values.startDate || !values.endDate) return "Choose your start and end dates.";
      if (values.endDate < values.startDate) return "The end date cannot be before the start date.";
      if (daysInclusive(values.startDate, values.endDate) > MAX_TRIP_DAYS) return `Trips can be up to ${MAX_TRIP_DAYS} days long.`;
      return null;
    }
    case 2:
      return values.adults >= 1 ? null : "At least one adult is required.";
    case 3:
      return values.budgetTotal > 0 ? null : "Enter your total budget for the trip.";
    default:
      return null;
  }
}

const GENERATION_MESSAGES = ["Saving your trip…", "Finding real places on the map…", "Checking the weather forecast…", "Arranging your days…", "Verifying places and working out routes…"];

export function TripWizard({ trip }: { trip?: TripDTO }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const editing = Boolean(trip);
  const [values, setValues] = useState<Values>(() => (trip ? fromTrip(trip) : EMPTY));
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(editing);
  const [messageIndex, setMessageIndex] = useState(0);
  const headingRef = useRef<HTMLDivElement>(null);
  const prefill = usePlaceFromQuery("q");

  // Restore an unfinished draft (new trips only) so nothing typed is lost on refresh or navigation.
  // localStorage only exists in the browser, so this has to run after hydration.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (editing) return;
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { values: Values; step: number };
        setValues({ ...EMPTY, ...parsed.values });
        setStep(Math.min(STEPS.length - 1, parsed.step ?? 0));
      }
    } catch {
      // Ignore unreadable drafts.
    }
    setRestored(true);
  }, [editing]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (editing || !restored) return;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ values, step }));
  }, [values, step, editing, restored]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setError(null);
    setValues((current) => ({ ...current, [key]: value }));
  };

  const addDestination = (place: GeoResult) => {
    setError(null);
    setValues((current) => {
      if (current.destinations.length >= MAX_DESTINATIONS) {
        toast.error(`You can add up to ${MAX_DESTINATIONS} destinations.`);
        return current;
      }
      if (current.destinations.some((destination) => destination.displayName === place.displayName)) return current;
      const first = current.destinations.length === 0;
      return {
        ...current,
        destinations: [
          ...current.destinations,
          { name: place.name, displayName: place.displayName, country: place.country ?? null, countryCode: place.countryCode ?? null, latitude: place.latitude, longitude: place.longitude, provider: place.provider, providerRef: place.providerRef },
        ],
        // The first destination no longer changes the budget currency silently; we only suggest it below.
        currency: current.currency || (first ? (currencyForCountry(place.countryCode) ?? "INR") : current.currency),
      };
    });
  };

  // Deep link: /trips/new?q=Kyoto adds that place as the first destination.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!restored || prefilled.current || !prefill.place) return;
    prefilled.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!values.destinations.length) addDestination(prefill.place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill.place, restored]);

  const totalDays = values.startDate && values.endDate && values.endDate >= values.startDate ? daysInclusive(values.startDate, values.endDate) : 0;
  const people = values.adults + (values.children ?? 0) + (values.infants ?? 0);
  const travellerType = classifyTravellers(values.adults, values.children ?? 0, values.infants ?? 0);
  const destinationCurrency = useMemo(() => currencyForCountry(values.destinations[0]?.countryCode), [values.destinations]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = tripInputSchema.parse({ ...values, title: values.title?.trim() || undefined, allergies: values.allergies || null, notes: values.notes || null });
      if (editing && trip) {
        await api<{ trip: TripDTO }>(`/api/trips/${trip.id}`, { method: "PATCH", body: payload });
        return { id: trip.id, warnings: [] as string[], generated: false };
      }
      const created = await api<{ trip: TripDTO }>("/api/trips", { method: "POST", body: payload });
      try {
        const result = await api<{ warnings: string[] }>(`/api/trips/${created.trip.id}/generate`, { method: "POST", body: { keepEdited: false } });
        return { id: created.trip.id, warnings: result.warnings, generated: true };
      } catch (generationError) {
        return { id: created.trip.id, warnings: [`Your trip was saved as a draft, but the itinerary could not be generated: ${errorMessage(generationError)}`], generated: false };
      }
    },
    onSuccess: ({ id, warnings, generated }) => {
      if (!editing) window.localStorage.removeItem(DRAFT_KEY);
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      queryClient.invalidateQueries({ queryKey: ["trip", id] });
      if (editing) toast.success("Trip details saved. Regenerate the itinerary to apply them to your days.");
      else if (generated) toast.success("Your itinerary is ready");
      for (const warning of warnings) toast.warning(warning, { duration: 12_000 });
      router.push(`/trips/${id}`);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  useEffect(() => {
    if (!save.isPending || editing) return;
    const timer = setInterval(() => setMessageIndex((index) => Math.min(index + 1, GENERATION_MESSAGES.length - 1)), 6000);
    return () => clearInterval(timer);
  }, [save.isPending, editing]);

  const goTo = (target: number) => {
    setError(null);
    setStep(target);
    headingRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const next = () => {
    const problem = validateStep(step, values);
    if (problem) return setError(problem);
    goTo(Math.min(STEPS.length - 1, step + 1));
  };

  const submit = () => {
    for (let index = 0; index < STEPS.length - 1; index++) {
      const problem = validateStep(index, values);
      if (problem) {
        setStep(index);
        setError(problem);
        return;
      }
    }
    setMessageIndex(0);
    save.mutate();
  };

  const range: DateRange | undefined = values.startDate ? { from: isoToLocalDate(values.startDate), to: values.endDate ? isoToLocalDate(values.endDate) : undefined } : undefined;

  if (save.isPending && !editing) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-md flex-col items-center justify-center text-center" role="status" aria-live="polite">
        <span className="grid size-14 place-items-center rounded-full bg-accent text-primary">
          <Sparkles className="size-6 animate-pulse" />
        </span>
        <h2 className="mt-6 text-2xl font-semibold">Building your trip</h2>
        <p className="mt-2 text-sm text-muted-foreground">{GENERATION_MESSAGES[messageIndex]}</p>
        <p className="mt-6 text-xs text-muted-foreground">This usually takes 20–90 seconds. Places are checked against live map data, so please keep this tab open.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl" ref={headingRef}>
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>
            Step {step + 1} of {STEPS.length} · <span className="text-foreground">{STEPS[step]}</span>
          </span>
          {!editing && values.destinations.length ? (
            <button
              type="button"
              className="hover:text-foreground hover:underline"
              onClick={() => {
                window.localStorage.removeItem(DRAFT_KEY);
                setValues(EMPTY);
                goTo(0);
              }}
            >
              Start over
            </button>
          ) : null}
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} className="mt-2 h-1.5" aria-label="Wizard progress" />
        <ol className="mt-3 hidden gap-1 sm:flex">
          {STEPS.map((name, index) => (
            <li key={name} className="flex-1">
              <button
                type="button"
                disabled={index > step}
                onClick={() => goTo(index)}
                aria-current={index === step ? "step" : undefined}
                className={cn("w-full truncate rounded-md py-1 text-xs font-medium transition-colors", index === step ? "text-primary" : index < step ? "text-foreground hover:bg-muted" : "text-muted-foreground/60")}
              >
                {name}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
        {step === 0 ? (
          <section>
            <StepHeading title="Where do you want to go?" description="Search a city, region, country or a specific attraction. Add several stops for a multi-city journey — days are split across them in order." />
            <DestinationSearch onSelect={addDestination} size="lg" autoFocus aria-label="Search destinations" placeholder={values.destinations.length ? "Add another destination" : "Try “Goa”, “Kyoto” or “Swiss Alps”"} />
            {prefill.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Looking up {prefill.name}…</p> : null}
            {values.destinations.length ? (
              <ol className="mt-4 space-y-2">
                {values.destinations.map((destination, index) => (
                  <li key={destination.displayName} className="flex items-center gap-3 rounded-xl border bg-background px-3 py-2.5">
                    <GripVertical className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{destination.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{destination.displayName}</span>
                    </span>
                    {index > 0 ? (
                      <button
                        type="button"
                        className="text-xs font-medium text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          const list = [...values.destinations];
                          [list[index - 1], list[index]] = [list[index], list[index - 1]];
                          set("destinations", list);
                        }}
                      >
                        Move up
                      </button>
                    ) : null}
                    <button type="button" aria-label={`Remove ${destination.name}`} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => set("destinations", values.destinations.filter((_, i) => i !== index))}>
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}

            <div className="mt-8">
              <Label htmlFor="start-location" className="text-sm font-semibold">
                Starting from <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <p className="mt-0.5 mb-2 text-xs text-muted-foreground">Where your journey begins — used for transport planning.</p>
              <DestinationSearch
                id="start-location"
                keepValue
                value={values.startLocation?.name ?? ""}
                placeholder="Your home city"
                onSelect={(place) => set("startLocation", { name: place.displayName, latitude: place.latitude, longitude: place.longitude })}
                onClear={() => set("startLocation", null)}
              />
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section>
            <StepHeading title="When are you travelling?" description="Dates are calendar days at your destination, so they stay correct whatever timezone you plan from." />
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="flex h-14 w-full items-center gap-3 rounded-xl border bg-background px-4 text-left transition-colors hover:border-primary/40">
                  <CalendarDays className="size-5 text-muted-foreground" />
                  <span className="flex-1">
                    {values.startDate ? (
                      <span className="text-sm font-medium">
                        {formatDate(values.startDate)} <span className="text-muted-foreground">→</span> {values.endDate ? formatDate(values.endDate) : "choose an end date"}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">Select start and end dates</span>
                    )}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-2">
                <Calendar
                  mode="range"
                  numberOfMonths={2}
                  selected={range}
                  defaultMonth={range?.from}
                  disabled={{ before: new Date() }}
                  onSelect={(selected) => {
                    setError(null);
                    setValues((current) => ({ ...current, startDate: selected?.from ? localISODate(selected.from) : "", endDate: selected?.to ? localISODate(selected.to) : "" }));
                  }}
                />
              </PopoverContent>
            </Popover>
            {totalDays ? (
              <p className="mt-4 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
                <span className="font-semibold">
                  {totalDays} {totalDays === 1 ? "day" : "days"}
                </span>{" "}
                · {totalDays - 1} {totalDays - 1 === 1 ? "night" : "nights"}
              </p>
            ) : null}
            <label className="mt-6 flex items-center justify-between gap-4 rounded-xl border px-4 py-3">
              <span>
                <span className="block text-sm font-semibold">My dates are flexible</span>
                <span className="block text-xs text-muted-foreground">Saved with the trip as a reminder; the plan still uses the dates above.</span>
              </span>
              <Switch checked={values.flexibleDates} onCheckedChange={(checked) => set("flexibleDates", checked)} aria-label="My dates are flexible" />
            </label>
          </section>
        ) : null}

        {step === 2 ? (
          <section>
            <StepHeading title="Who is travelling?" description="Activities and costs are planned for your whole party." />
            <div className="divide-y rounded-xl border px-4">
              <Counter label="Adults" hint="Age 13 and above" value={values.adults} min={1} onChange={(value) => set("adults", value)} />
              <Counter label="Children" hint="Age 2–12" value={values.children ?? 0} onChange={(value) => set("children", value)} />
              <Counter label="Infants" hint="Under 2" value={values.infants ?? 0} max={10} onChange={(value) => set("infants", value)} />
            </div>
            <p className="mt-4 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
              <span className="font-semibold">
                {people} {people === 1 ? "traveller" : "travellers"}
              </span>{" "}
              · {labelOf(TRAVELLER_TYPES, travellerType)} trip
            </p>
          </section>
        ) : null}

        {step === 3 ? (
          <section>
            <StepHeading title="What is your budget?" description="Your total for the whole party, covering everything you want to track." />
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <div>
                <Label htmlFor="budget">Total budget</Label>
                <Input
                  id="budget"
                  inputMode="decimal"
                  className="mt-1.5 h-12 text-lg font-semibold"
                  placeholder="50000"
                  value={values.budgetTotal ? String(values.budgetTotal) : ""}
                  onChange={(event) => {
                    const parsed = Number(event.target.value.replace(/[^\d.]/g, ""));
                    set("budgetTotal", Number.isFinite(parsed) ? parsed : 0);
                  }}
                />
              </div>
              <div>
                <Label htmlFor="currency">Currency</Label>
                <Select value={values.currency} onValueChange={(value) => set("currency", value)}>
                  <SelectTrigger id="currency" className="mt-1.5 h-12! w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {CURRENCIES.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        {currency.code} — {currency.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {destinationCurrency && destinationCurrency !== values.currency ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {values.destinations[0]?.name} uses {destinationCurrency}. Your budget stays in {values.currency}; expenses in other currencies are converted with the rate of the day.
              </p>
            ) : null}
            {values.budgetTotal > 0 ? (
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-accent px-4 py-3">
                  <dt className="text-xs text-accent-foreground/70">Per person</dt>
                  <dd className="text-base font-semibold text-accent-foreground">{formatMoney(values.budgetTotal / Math.max(1, people), values.currency)}</dd>
                </div>
                <div className="rounded-xl bg-accent px-4 py-3">
                  <dt className="text-xs text-accent-foreground/70">Per day{totalDays ? "" : " (set dates first)"}</dt>
                  <dd className="text-base font-semibold text-accent-foreground">{totalDays ? formatMoney(values.budgetTotal / totalDays, values.currency) : "—"}</dd>
                </div>
              </dl>
            ) : null}
            <p className="mt-8 mb-3 text-sm font-semibold">Travel style</p>
            <OptionCards label="Travel style" options={BUDGET_TIERS} value={values.budgetTier ?? "moderate"} onChange={(value) => set("budgetTier", value)} />
          </section>
        ) : null}

        {step === 4 ? (
          <section>
            <StepHeading title="What do you enjoy?" description="Pick as many as you like — they decide which places make it into your days." />
            <ChipGroup label="Interests" options={INTERESTS} value={values.interests} onChange={(value) => set("interests", value)} icons={INTEREST_ICONS} />
            <p className="mt-8 mb-3 text-sm font-semibold">Travel pace</p>
            <OptionCards label="Travel pace" options={PACES} value={values.pace ?? "balanced"} onChange={(value) => set("pace", value)} />
          </section>
        ) : null}

        {step === 5 ? (
          <section>
            <StepHeading title="How will you get around?" description="Choose every option you are happy to use. Walking-only trips get walking routes between stops; otherwise routes are by road." />
            <ChipGroup label="Transport" options={TRANSPORT_MODES} value={values.transportModes} onChange={(value) => set("transportModes", value)} icons={TRANSPORT_ICONS} />
          </section>
        ) : null}

        {step === 6 ? (
          <section>
            <StepHeading title="Where would you like to stay?" description="Used to suggest the right kind of stays. TripMate does not book rooms." />
            <ChipGroup
              label="Accommodation"
              options={ACCOMMODATION_TYPES}
              value={values.accommodationTypes}
              onChange={(next) => {
                // "No accommodation required" is exclusive.
                const pickedNone = next.includes("none") && !values.accommodationTypes.includes("none");
                set("accommodationTypes", pickedNone ? ["none"] : next.filter((entry) => entry !== "none"));
              }}
            />
          </section>
        ) : null}

        {step === 7 ? (
          <section>
            <StepHeading title="Any food preferences?" description="Restaurants are chosen to match where the map data says so. Always confirm dietary needs with the restaurant." />
            <ChipGroup
              label="Food preferences"
              options={DIETARY}
              value={values.dietary}
              onChange={(next) => {
                const pickedNone = next.includes("no_preference") && !values.dietary.includes("no_preference");
                set("dietary", pickedNone ? ["no_preference"] : next.filter((entry) => entry !== "no_preference"));
              }}
            />
            <div className="mt-8 space-y-1.5">
              <Label htmlFor="allergies">Allergies and other dietary requirements</Label>
              <Textarea id="allergies" rows={2} maxLength={500} placeholder="e.g. peanut allergy, no onion or garlic" value={values.allergies ?? ""} onChange={(event) => set("allergies", event.target.value)} />
            </div>
            <div className="mt-5 space-y-1.5">
              <Label htmlFor="notes">Anything else we should know?</Label>
              <Textarea id="notes" rows={2} maxLength={1000} placeholder="e.g. travelling with grandparents, want one free afternoon" value={values.notes ?? ""} onChange={(event) => set("notes", event.target.value)} />
            </div>
          </section>
        ) : null}

        {step === 8 ? (
          <section>
            <StepHeading title={editing ? "Review your changes" : "Ready to build your trip"} description="Check the details. You can edit anything now or later." />
            <div className="space-y-1.5">
              <Label htmlFor="title">Trip name</Label>
              <Input id="title" className="h-10" maxLength={120} placeholder={totalDays && values.destinations[0] ? `${totalDays} days in ${values.destinations[0].name}` : "Name your trip"} value={values.title ?? ""} onChange={(event) => set("title", event.target.value)} />
            </div>
            <div className="mt-4 divide-y rounded-xl border px-4">
              <SummaryRow label="Destinations" onEdit={() => goTo(0)}>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {values.destinations.map((destination, index) => (
                    <span key={destination.displayName} className="inline-flex items-center gap-1 font-medium">
                      {index > 0 ? <ArrowRight className="size-3 text-muted-foreground" /> : <MapPin className="size-3.5 text-primary" />}
                      {destination.name}
                    </span>
                  ))}
                </span>
                {values.startLocation ? <span className="mt-0.5 block text-muted-foreground">From {values.startLocation.name}</span> : null}
              </SummaryRow>
              <SummaryRow label="Dates" onEdit={() => goTo(1)}>
                {values.startDate && values.endDate ? (
                  <>
                    <span className="font-medium">
                      {formatDate(values.startDate)} – {formatDate(values.endDate)}
                    </span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {totalDays} days, {totalDays - 1} nights{values.flexibleDates ? " · flexible" : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-destructive">Not set</span>
                )}
              </SummaryRow>
              <SummaryRow label="Travellers" onEdit={() => goTo(2)}>
                <span className="font-medium">
                  {values.adults} adults{values.children ? `, ${values.children} children` : ""}
                  {values.infants ? `, ${values.infants} infants` : ""}
                </span>
                <span className="text-muted-foreground"> · {labelOf(TRAVELLER_TYPES, travellerType)}</span>
              </SummaryRow>
              <SummaryRow label="Budget" onEdit={() => goTo(3)}>
                <span className="font-medium">{values.budgetTotal > 0 ? formatMoney(values.budgetTotal, values.currency) : <span className="text-destructive">Not set</span>}</span>
                <span className="text-muted-foreground"> · {labelOf(BUDGET_TIERS, values.budgetTier ?? "moderate")}</span>
              </SummaryRow>
              <SummaryRow label="Interests & pace" onEdit={() => goTo(4)}>
                {values.interests.length ? values.interests.map((value) => labelOf(INTERESTS, value)).join(", ") : <span className="text-muted-foreground">No interests selected</span>}
                <span className="text-muted-foreground"> · {labelOf(PACES, values.pace ?? "balanced")} pace</span>
              </SummaryRow>
              <SummaryRow label="Transport" onEdit={() => goTo(5)}>
                {values.transportModes.length ? values.transportModes.map((value) => labelOf(TRANSPORT_MODES, value)).join(", ") : <span className="text-muted-foreground">No preference</span>}
              </SummaryRow>
              <SummaryRow label="Stay" onEdit={() => goTo(6)}>
                {values.accommodationTypes.length ? values.accommodationTypes.map((value) => labelOf(ACCOMMODATION_TYPES, value)).join(", ") : <span className="text-muted-foreground">No preference</span>}
              </SummaryRow>
              <SummaryRow label="Food" onEdit={() => goTo(7)}>
                {values.dietary.length ? values.dietary.map((value) => labelOf(DIETARY, value)).join(", ") : <span className="text-muted-foreground">No preference</span>}
                {values.allergies ? <span className="block text-muted-foreground">{values.allergies}</span> : null}
              </SummaryRow>
            </div>
          </section>
        ) : null}

        <FieldError>{error}</FieldError>

        <div className="mt-8 flex items-center justify-between gap-3 border-t pt-5">
          <Button type="button" variant="ghost" size="lg" className="h-10" onClick={() => (step === 0 ? router.back() : goTo(step - 1))}>
            <ArrowLeft /> {step === 0 ? "Cancel" : "Back"}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" size="lg" className="h-10 px-5" onClick={next}>
              Continue <ArrowRight />
            </Button>
          ) : (
            <Button type="button" size="lg" className="h-10 px-5" onClick={submit} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {editing ? "Save changes" : "Generate my trip"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
