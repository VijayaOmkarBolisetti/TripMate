"use client";

import { useParams } from "next/navigation";
import { ErrorState } from "@/components/common/states";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { TripWizard } from "@/components/trip/trip-wizard";
import { useTrip } from "@/hooks/use-trip";
import { errorMessage } from "@/lib/client/api";

export function EditTrip() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading, error, refetch } = useTrip(id);
  if (isLoading) return <PageSkeleton cards={1} />;
  if (error || !trip) return <ErrorState title="This trip could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;
  return <TripWizard trip={trip} />;
}
