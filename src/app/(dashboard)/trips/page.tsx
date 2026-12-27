import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { TripsView } from "@/components/trip/trips-view";

export const metadata: Metadata = { title: "My trips" };

export default function TripsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TripsView />
    </Suspense>
  );
}
