import "server-only";
import { haversine } from "@/lib/geo";
import { computeRoute, RouteUnavailableError } from "@/services/routes";
import type { RouteResult, TransportOption, TravelMode } from "@/types";

// Transport planning. Distances and road durations come from the routing provider.
// No booking provider is connected, so fares and seat availability are never shown —
// each mode links out to services where the traveller can check live prices.

export interface TransportQuery {
  from: { name: string; lat: number; lng: number; countryCode?: string | null };
  to: { name: string; lat: number; lng: number; countryCode?: string | null };
  date?: string;
}

const enc = encodeURIComponent;

async function tryRoute(query: TransportQuery, mode: TravelMode): Promise<RouteResult | string> {
  try {
    return await computeRoute([{ lat: query.from.lat, lng: query.from.lng }, { lat: query.to.lat, lng: query.to.lng }], mode, false);
  } catch (error) {
    return error instanceof RouteUnavailableError ? error.message : "Routing is temporarily unavailable.";
  }
}

export async function getTransportOptions(query: TransportQuery): Promise<{ straightLineMeters: number; options: TransportOption[]; drivingRoute: RouteResult | null }> {
  const { from, to, date } = query;
  const straight = Math.round(haversine(from.lat, from.lng, to.lat, to.lng));
  const km = straight / 1000;
  const india = from.countryCode === "IN" || to.countryCode === "IN";
  const europe = ["FR", "DE", "IT", "ES", "NL", "BE", "AT", "CH", "GB", "PT", "CZ", "PL"].includes(to.countryCode ?? "");
  const pair = `${from.name} to ${to.name}`;
  const gmaps = (mode: string) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=${mode}`;
  const rome2rio = { name: "Rome2Rio", url: `https://www.rome2rio.com/map/${enc(from.name)}/${enc(to.name)}` };

  const [driving, walking, cycling, transit] = await Promise.all([
    km <= 3000 ? tryRoute(query, "driving") : Promise.resolve("Too far for a road route."),
    km <= 30 ? tryRoute(query, "walking") : Promise.resolve("Too far to walk."),
    km <= 150 ? tryRoute(query, "cycling") : Promise.resolve("Too far to cycle."),
    km <= 1500 ? tryRoute(query, "transit") : Promise.resolve("Too far for a single public-transport route."),
  ]);

  const routed = (result: RouteResult | string) => (typeof result === "string" ? null : result);
  const road = routed(driving);
  const roadFields = road
    ? { distanceMeters: road.distanceMeters, distanceBasis: "routed" as const, durationSeconds: road.durationSeconds, durationBasis: "routed" as const }
    : { distanceMeters: straight, distanceBasis: "straight_line" as const, durationSeconds: null, durationBasis: null };
  const roadNote = road ? `Road route from ${road.provider}. Typical traffic, no stops.` : typeof driving === "string" ? driving : "";
  const noFares = "Fares and availability are not shown — no booking provider is connected.";

  const options: TransportOption[] = [
    {
      mode: "flight",
      label: "Flight",
      available: km >= 200,
      distanceMeters: straight,
      distanceBasis: "straight_line",
      // Air time only, at a typical 750 km/h cruise plus 30 minutes for climb and descent.
      durationSeconds: km >= 200 ? Math.round((km / 750) * 3600 + 1800) : null,
      durationBasis: km >= 200 ? "rough_estimate" : null,
      note: km >= 200 ? `Rough air time only; airport transfers and check-in are extra. Whether a direct flight exists is not checked. ${noFares}` : "Too short a distance for a flight to make sense.",
      providers: [
        { name: "Google Flights", url: `https://www.google.com/travel/flights?q=${enc(`Flights from ${from.name} to ${to.name}${date ? ` on ${date}` : ""}`)}` },
        { name: "Skyscanner", url: `https://www.skyscanner.net/transport/flights-from/${enc(from.name)}/` },
      ],
    },
    {
      mode: "train",
      label: "Train",
      available: km >= 20,
      distanceMeters: straight,
      distanceBasis: "straight_line",
      durationSeconds: null,
      durationBasis: null,
      note: `Whether a rail line serves this route is not checked. ${noFares}`,
      providers: [...(india ? [{ name: "IRCTC", url: "https://www.irctc.co.in/nget/train-search" }] : []), ...(europe ? [{ name: "Trainline", url: "https://www.thetrainline.com/" }] : []), rome2rio],
    },
    {
      mode: "bus",
      label: "Bus",
      available: km >= 5,
      ...roadFields,
      // A coach follows the same road but is slower than a car; we do not guess by how much.
      durationSeconds: null,
      durationBasis: null,
      note: `${road ? "Distance is the road route; bus journey times vary by operator. " : ""}${noFares}`,
      providers: [...(india ? [{ name: "redBus", url: "https://www.redbus.in/" }] : [{ name: "FlixBus", url: "https://global.flixbus.com/" }]), rome2rio],
    },
    {
      mode: "rental_car",
      label: "Rental car / own vehicle",
      available: Boolean(road),
      ...roadFields,
      note: `${roadNote} Rental rates are not shown.`,
      providers: [
        { name: "Google Maps directions", url: gmaps("driving") },
        ...(india ? [{ name: "Zoomcar", url: "https://www.zoomcar.com/" }] : []),
        { name: "Rentalcars.com", url: "https://www.rentalcars.com/" },
      ],
    },
    {
      mode: "rental_bike",
      label: "Rental bike / scooter",
      available: Boolean(road) && km <= 300,
      ...roadFields,
      note: km > 300 ? "A long ride — usually better split over days." : `${roadNote} Motorbike times are similar to driving. Rental rates are not shown.`,
      providers: [{ name: "Search local rentals", url: `https://www.google.com/search?q=${enc(`bike scooter rental in ${to.name}`)}` }],
    },
    {
      mode: "taxi",
      label: "Taxi / cab",
      available: Boolean(road) && km <= 500,
      ...roadFields,
      note: `${roadNote} Fares depend on the operator and are not estimated.`,
      providers: [
        { name: "Uber", url: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${from.lat}&pickup[longitude]=${from.lng}&dropoff[latitude]=${to.lat}&dropoff[longitude]=${to.lng}` },
        ...(india ? [{ name: "Ola", url: "https://www.olacabs.com/" }] : []),
      ],
    },
    {
      mode: "public_transport",
      label: "Public transport",
      available: true,
      distanceMeters: routed(transit)?.distanceMeters ?? straight,
      distanceBasis: routed(transit) ? "routed" : "straight_line",
      durationSeconds: routed(transit)?.durationSeconds ?? null,
      durationBasis: routed(transit) ? "routed" : null,
      note: routed(transit) ? `Transit route from ${routed(transit)!.provider}.` : `${typeof transit === "string" ? transit : ""} Open Google Maps for live transit options.`,
      providers: [{ name: "Google Maps transit", url: gmaps("transit") }, rome2rio],
    },
    {
      mode: "cycling",
      label: "Cycling",
      available: Boolean(routed(cycling)),
      distanceMeters: routed(cycling)?.distanceMeters ?? straight,
      distanceBasis: routed(cycling) ? "routed" : "straight_line",
      durationSeconds: routed(cycling)?.durationSeconds ?? null,
      durationBasis: routed(cycling) ? "routed" : null,
      note: routed(cycling) ? `Cycle route from ${routed(cycling)!.provider}.` : (cycling as string),
      providers: [{ name: "Google Maps cycling", url: gmaps("bicycling") }],
    },
    {
      mode: "walking",
      label: "Walking",
      available: Boolean(routed(walking)),
      distanceMeters: routed(walking)?.distanceMeters ?? straight,
      distanceBasis: routed(walking) ? "routed" : "straight_line",
      durationSeconds: routed(walking)?.durationSeconds ?? null,
      durationBasis: routed(walking) ? "routed" : null,
      note: routed(walking) ? `Walking route from ${routed(walking)!.provider}.` : (walking as string),
      providers: [{ name: "Google Maps walking", url: gmaps("walking") }],
    },
  ];

  void pair;
  return { straightLineMeters: straight, options, drivingRoute: road };
}
