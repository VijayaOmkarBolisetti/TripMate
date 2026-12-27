import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { EditTrip } from "@/components/trip/edit-trip";

export const metadata: Metadata = { title: "Edit trip" };

export default function EditTripPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={1} />}>
      <EditTrip />
    </Suspense>
  );
}
