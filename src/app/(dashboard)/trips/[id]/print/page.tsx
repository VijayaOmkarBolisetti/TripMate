import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { PrintTrip } from "@/components/trip/print-trip";

export const metadata: Metadata = { title: "Itinerary PDF" };

export default function PrintTripPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={2} />}>
      <PrintTrip />
    </Suspense>
  );
}
