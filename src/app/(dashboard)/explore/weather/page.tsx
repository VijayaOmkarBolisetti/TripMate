import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { WeatherView } from "@/components/explore/weather-view";

export const metadata: Metadata = {
  title: "Weather forecast",
  description: "Current conditions and the daily forecast for any destination.",
};

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WeatherView />
    </Suspense>
  );
}
