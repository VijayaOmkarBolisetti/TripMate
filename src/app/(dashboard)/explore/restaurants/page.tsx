import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { RestaurantsView } from "@/components/explore/restaurants-view";

export const metadata: Metadata = {
  title: "Food and restaurants",
  description: "Restaurants, cafés and street food near a destination or your location.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RestaurantsView />
    </Suspense>
  );
}
