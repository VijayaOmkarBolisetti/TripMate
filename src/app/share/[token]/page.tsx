import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { Logo } from "@/components/layout/logo";
import { SharedTrip } from "@/components/trip/shared-trip";

export const metadata: Metadata = { title: "Shared itinerary", robots: { index: false } };

export default function SharedTripPage() {
  return (
    <>
      <header className="no-print border-b">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <span className="text-xs text-muted-foreground">Shared itinerary · read-only</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Suspense fallback={<PageSkeleton cards={3} />}>
          <SharedTrip />
        </Suspense>
      </main>
    </>
  );
}
