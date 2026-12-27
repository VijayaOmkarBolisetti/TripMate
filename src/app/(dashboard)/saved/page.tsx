import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { SavedView } from "@/components/trip/saved-view";

export const metadata: Metadata = { title: "Saved places" };

export default function SavedPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SavedView />
    </Suspense>
  );
}
