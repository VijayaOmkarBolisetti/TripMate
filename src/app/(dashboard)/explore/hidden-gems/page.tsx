import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { HiddenGemsView } from "@/components/explore/hidden-gems-view";

export const metadata: Metadata = {
  title: "Hidden gems",
  description: "Find lesser-known places around any destination, from real map data.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HiddenGemsView />
    </Suspense>
  );
}
