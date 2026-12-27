import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { HotelsView } from "@/components/explore/hotels-view";

export const metadata: Metadata = {
  title: "Places to stay",
  description: "Browse hotels, hostels and guest houses on the map and check rates on external booking sites.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HotelsView />
    </Suspense>
  );
}
