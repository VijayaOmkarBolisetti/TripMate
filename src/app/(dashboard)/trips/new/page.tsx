import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { TripWizard } from "@/components/trip/trip-wizard";

export const metadata: Metadata = { title: "Plan a trip" };

export default function NewTripPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={1} />}>
      <TripWizard />
    </Suspense>
  );
}
