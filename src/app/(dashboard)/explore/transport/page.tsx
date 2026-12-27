import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { TransportView } from "@/components/explore/transport-view";

export const metadata: Metadata = {
  title: "Getting there",
  description: "Compare ways to travel between two places with real route distances.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransportView />
    </Suspense>
  );
}
