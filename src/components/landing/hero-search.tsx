"use client";

import { useRouter } from "next/navigation";
import { DestinationSearch } from "@/components/common/destination-search";

/** Hero destination box: picking a place opens the trip wizard with it pre-filled. */
export function HeroSearch({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <DestinationSearch
      size="lg"
      className={className}
      placeholder="Where do you want to go?"
      aria-label="Search for a destination to plan a trip"
      onSelect={(place) => router.push("/trips/new?q=" + encodeURIComponent(place.name))}
    />
  );
}
