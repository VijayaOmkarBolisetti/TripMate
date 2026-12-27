"use client";

import { useParams } from "next/navigation";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { ErrorState } from "@/components/common/states";
import { ItineraryTab } from "@/components/itinerary/itinerary-tab";
import { TripHeader } from "@/components/trip/trip-workspace";
import { useSharedTrip } from "@/hooks/use-trip";

export function SharedTrip() {
  const { token } = useParams<{ token: string }>();
  const { data: trip, isLoading, error } = useSharedTrip(token);
  if (isLoading) return <PageSkeleton cards={3} />;
  if (error || !trip) return <ErrorState title="This link is not available" message="The itinerary may have been unshared or deleted by its owner." />;
  return (
    <div className="space-y-6">
      <TripHeader trip={trip} />
      <ItineraryTab trip={trip} onGenerate={() => {}} generating={false} />
    </div>
  );
}
