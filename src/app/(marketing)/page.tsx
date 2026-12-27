import type { Metadata } from "next";
import { ClosingCta } from "@/components/landing/closing-cta";
import { HiddenGems, PopularDestinations, TrendingDestinations } from "@/components/landing/destination-sections";
import { Experiences } from "@/components/landing/experiences";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { getLandingImages } from "@/components/landing/images";
import { Inspiration } from "@/components/landing/inspiration";
import { Stays } from "@/components/landing/stays";
import { TravellerScenarios } from "@/components/landing/traveller-scenarios";
import { HERO_PHOTO } from "@/constants/landing";

export const metadata: Metadata = {
  title: "TripMate AI — Day-by-day trip plans built from real places",
  description:
    "Plan a trip in minutes. TripMate AI gathers real places from maps and arranges them into a day-by-day itinerary you can edit, budget in rupees and share, for destinations in India and abroad.",
};

export default async function LandingPage() {
  // Cached ("use cache", revalidated daily), so the whole page is part of the static shell.
  const images = await getLandingImages();

  return (
    <>
      <Hero photo={images[HERO_PHOTO.wiki]} />
      <PopularDestinations images={images} />
      <HowItWorks />
      <TrendingDestinations images={images} />
      <HiddenGems images={images} />
      <Experiences images={images} />
      <Stays />
      <Inspiration images={images} />
      <TravellerScenarios />
      <ClosingCta />
    </>
  );
}
