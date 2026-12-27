import {
  Backpack, BedDouble, Building2, CalendarRange, Castle, Compass, HeartHandshake, Home, Map, Mountain, Palmtree, PawPrint, Route, Sparkles, Sunrise, Umbrella, Users, UtensilsCrossed, Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * Static editorial content for the landing page.
 * Nothing here is measured data: no prices, ratings, visitor counts or coordinates.
 * `wiki` is the exact English Wikipedia article title used to fetch a real photo.
 */

export interface LandingPlace {
  /** Name shown on the card and sent to the trip wizard as `?q=`. */
  name: string;
  region: string;
  blurb: string;
  wiki: string;
  /** Key of CATEGORY_STYLES, used for the fallback tile when no photo is available. */
  category: string;
}

export const HERO_PHOTO = { wiki: "Udaipur", caption: "City Palace, Udaipur, Rajasthan", alt: "The City Palace of Udaipur beside Lake Pichola in the evening" };

export const HERO_SUGGESTIONS = ["Jaipur", "Goa", "Ladakh", "Bangkok"];

export const HERO_POINTS = ["Day-by-day itinerary", "Budgets in rupees", "Maps, weather and checklists"];

export const POPULAR_DESTINATIONS: LandingPlace[] = [
  { name: "Jaipur", region: "Rajasthan, India", blurb: "Pink-sandstone palaces, hill forts and bazaars that reward a slow walk.", wiki: "Jaipur", category: "attraction" },
  { name: "Goa", region: "India", blurb: "Beaches, Portuguese-era quarters and seafood shacks.", wiki: "Goa", category: "beach" },
  { name: "Alappuzha", region: "Kerala, India", blurb: "Houseboats and canals through the backwaters.", wiki: "Kerala backwaters", category: "nature" },
  { name: "Ladakh", region: "India", blurb: "High passes, monasteries and cold-desert valleys.", wiki: "Ladakh", category: "mountain" },
  { name: "Bangkok", region: "Thailand", blurb: "Riverside temples, night markets and street food.", wiki: "Bangkok", category: "destination" },
];

export const TRENDING_DESTINATIONS: LandingPlace[] = [
  { name: "Varkala", region: "Kerala, India", blurb: "Cliff-top cafés above the sea", wiki: "Varkala", category: "beach" },
  { name: "Rishikesh", region: "Uttarakhand, India", blurb: "Yoga, rafting and the Ganges", wiki: "Rishikesh", category: "temple" },
  { name: "Darjeeling", region: "West Bengal, India", blurb: "Tea estates and Himalayan views", wiki: "Darjeeling", category: "mountain" },
  { name: "Ha Long Bay", region: "Vietnam", blurb: "Limestone islands by boat", wiki: "Ha Long Bay", category: "nature" },
  { name: "Ubud", region: "Bali, Indonesia", blurb: "Rice terraces and temples", wiki: "Ubud", category: "nature" },
  { name: "Baku", region: "Azerbaijan", blurb: "Walled old city on the Caspian", wiki: "Baku", category: "destination" },
];

export const HIDDEN_GEMS: LandingPlace[] = [
  { name: "Spiti Valley", region: "Himachal Pradesh, India", blurb: "A high-altitude valley of mud-brick monasteries and villages far above the tree line.", wiki: "Spiti Valley", category: "mountain" },
  { name: "Ziro", region: "Arunachal Pradesh, India", blurb: "Pine-ringed paddy fields and Apatani villages in a quiet eastern Himalayan valley.", wiki: "Ziro", category: "village" },
  { name: "Gokarna", region: "Karnataka, India", blurb: "A temple town with a string of beaches linked by headland trails.", wiki: "Gokarna, Karnataka", category: "beach" },
  { name: "Majuli", region: "Assam, India", blurb: "A river island on the Brahmaputra known for its satras and mask-making.", wiki: "Majuli", category: "hidden_gem" },
];

export interface LandingExperience {
  title: string;
  blurb: string;
  wiki: string;
  photoOf: string;
  category: string;
  icon: LucideIcon;
}

export const EXPERIENCES: LandingExperience[] = [
  { title: "Mountains", blurb: "Hill stations, high passes and trekking bases.", wiki: "Kangchenjunga", photoOf: "Kangchenjunga", category: "mountain", icon: Mountain },
  { title: "Beaches", blurb: "Quiet coves to lively shorelines.", wiki: "Radhanagar Beach", photoOf: "Radhanagar Beach, Andaman Islands", category: "beach", icon: Umbrella },
  { title: "Heritage", blurb: "Forts, ruins and old cities.", wiki: "Hampi", photoOf: "Hampi, Karnataka", category: "attraction", icon: Castle },
  { title: "Wildlife", blurb: "National parks and safaris.", wiki: "Jim Corbett National Park", photoOf: "Jim Corbett National Park", category: "nature", icon: PawPrint },
  { title: "Food trails", blurb: "Markets and street-food lanes.", wiki: "Indian cuisine", photoOf: "a traditional Indian thali", category: "street_food", icon: UtensilsCrossed },
  { title: "Road trips", blurb: "Routes worth the drive.", wiki: "Rohtang Pass", photoOf: "snow-capped mountains near Rohtang Pass", category: "trail", icon: Route },
  { title: "Spiritual journeys", blurb: "Ghats, temples and monasteries.", wiki: "Dashashwamedh Ghat", photoOf: "Dashashwamedh Ghat, Varanasi", category: "temple", icon: Sunrise },
];

export interface StayType {
  title: string;
  description: string;
  bestFor: string;
  icon: LucideIcon;
}

export const STAY_TYPES: StayType[] = [
  { title: "Hostels", description: "Dorms and simple private rooms with shared spaces.", bestFor: "Solo travellers and backpackers", icon: Backpack },
  { title: "Budget hotels", description: "Clean, no-frills rooms close to transport and sights.", bestFor: "Short stays and city breaks", icon: BedDouble },
  { title: "Homestays", description: "A room in a local home, often with home-cooked meals.", bestFor: "Families and slow travel", icon: Home },
  { title: "Premium hotels", description: "Full-service properties with dining and concierge.", bestFor: "Comfort and business trips", icon: Building2 },
  { title: "Luxury resorts", description: "Destination stays with spas, pools and private space.", bestFor: "Honeymoons and special occasions", icon: Palmtree },
];

export interface InspirationIdea {
  kicker: string;
  title: string;
  summary: string;
  place: string;
  wiki: string;
  category: string;
}

export const INSPIRATION: InspirationIdea[] = [
  {
    kicker: "Long weekend",
    title: "A long weekend in Pondicherry",
    summary: "Mornings on the promenade, afternoons in the French Quarter's cafés and a day trip out to Auroville. Small enough to cover on foot and by cycle.",
    place: "Pondicherry",
    wiki: "Pondicherry",
    category: "attraction",
  },
  { kicker: "Culture", title: "Five unhurried days in Kyoto", summary: "Temples, gardens and tea houses, paced so you are not racing between them.", place: "Kyoto", wiki: "Kyoto", category: "temple" },
  { kicker: "Monsoon", title: "Munnar when the hills turn green", summary: "Tea estates, viewpoints and waterfalls at their fullest.", place: "Munnar", wiki: "Munnar", category: "nature" },
  { kicker: "Islands", title: "Santorini beyond the sunset crowd", summary: "Caldera walks, quieter villages and black-sand beaches.", place: "Santorini", wiki: "Oia, Greece", category: "viewpoint" },
];

export interface HowItWorksStep {
  title: string;
  description: string;
  icon: LucideIcon;
}

export const HOW_IT_WORKS: HowItWorksStep[] = [
  { title: "Tell us about the trip", description: "Destination, dates, who is travelling, your pace and a budget in rupees.", icon: CalendarRange },
  { title: "We gather real places", description: "Sights, food and stays are pulled from map data, so every stop exists and has a location.", icon: Map },
  { title: "AI arranges your days", description: "Nearby places are grouped into a realistic day-by-day plan with travel time in mind.", icon: Sparkles },
  { title: "Edit, budget and share", description: "Reorder stops, track spending, check the weather and share the plan with your group.", icon: Wallet },
];

export interface TravellerScenario {
  scenario: string;
  need: string;
  outcomes: string[];
  icon: LucideIcon;
}

export const TRAVELLER_SCENARIOS: TravellerScenario[] = [
  {
    scenario: "A family of four planning six days in Kerala",
    need: "They want short travel days and time for the children to rest.",
    outcomes: ["Groups nearby sights so each day stays in one area", "Keeps a relaxed pace with fewer stops per day", "Tracks the shared budget in rupees"],
    icon: Users,
  },
  {
    scenario: "Two friends on a long weekend in Hampi",
    need: "They have three days and want to see the ruins without a guide.",
    outcomes: ["Orders the monuments into walkable clusters", "Shows everything on one map with directions", "Adds lesser-known spots from the hidden gems finder"],
    icon: Compass,
  },
  {
    scenario: "A couple planning a first trip abroad to Bali",
    need: "They are unsure how to split a week across the island.",
    outcomes: ["Suggests a day-by-day split across bases", "Converts spending between rupees and local currency", "Builds a packing and documents checklist"],
    icon: HeartHandshake,
  },
];

/** Every Wikipedia article the landing page needs a photo from. */
export const LANDING_WIKI_TITLES: string[] = [
  HERO_PHOTO.wiki,
  ...POPULAR_DESTINATIONS.map((place) => place.wiki),
  ...TRENDING_DESTINATIONS.map((place) => place.wiki),
  ...HIDDEN_GEMS.map((place) => place.wiki),
  ...EXPERIENCES.map((experience) => experience.wiki),
  ...INSPIRATION.map((idea) => idea.wiki),
];

export const tripLink = (place: string) => `/trips/new?q=${encodeURIComponent(place)}`;
export const hiddenGemLink = (place: string) => `/explore/hidden-gems?q=${encodeURIComponent(place)}`;

