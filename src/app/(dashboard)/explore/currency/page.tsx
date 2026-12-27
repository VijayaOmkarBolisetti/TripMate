import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { CurrencyView } from "@/components/explore/currency-view";

export const metadata: Metadata = {
  title: "Currency converter",
  description: "Convert travel budgets with real reference exchange rates.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CurrencyView />
    </Suspense>
  );
}
