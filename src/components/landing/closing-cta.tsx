import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function ClosingCta() {
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-7xl px-4 pt-2 pb-16 sm:px-6 sm:pb-20">
      <div className="flex flex-col gap-6 rounded-3xl bg-primary px-6 py-10 text-primary-foreground shadow-lg sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between lg:px-14">
        <div className="max-w-2xl">
          <h2 id="cta-title" className="text-3xl leading-tight font-semibold text-balance sm:text-4xl">
            Your next trip, planned in one sitting.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-primary-foreground/80 sm:text-base">Pick a destination and dates. You will have a day-by-day plan to refine in minutes.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Button asChild size="lg" variant="secondary" className="h-11 bg-white px-5 text-[0.95rem] text-foreground hover:bg-white/90 focus-visible:ring-white/60">
            <Link href="/trips/new">
              Start planning
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-11 border-white/35 bg-transparent px-5 text-[0.95rem] text-primary-foreground hover:bg-white/10 hover:text-primary-foreground focus-visible:ring-white/60">
            <Link href="/explore/hidden-gems">Explore hidden gems</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
