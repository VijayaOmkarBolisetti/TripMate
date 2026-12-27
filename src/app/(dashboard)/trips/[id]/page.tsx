import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { TripWorkspace } from "@/components/trip/trip-workspace";

export const metadata: Metadata = { title: "Trip" };

export default function TripPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={3} />}>
      <TripWorkspace />
    </Suspense>
  );
}
