import { ArrowRight, ChevronRight, Info } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/landing/reveal";
import { FOCUS_RING } from "@/components/landing/section-heading";
import { Button } from "@/components/ui/button";
import { STAY_TYPES } from "@/constants/landing";
import { cn } from "@/lib/utils";

/** Accommodation types only: there is no booking provider, so no named hotels, prices or ratings. */
export function Stays() {
  return (
    <section aria-labelledby="stays-title" className="border-y bg-secondary/50 py-14 sm:py-16">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Featured stays</p>
          <h2 id="stays-title" className="mt-2 text-3xl leading-tight font-semibold text-balance sm:text-4xl">
            A place to stay for every kind of trip
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
            Choose the style of stay that suits you, then browse real options near your destination on the map.
          </p>
          <Button asChild size="lg" className="mt-6 h-11 px-5">
            <Link href="/explore/hotels">
              Browse stays
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <p className="mt-5 flex max-w-md items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            TripMate does not sell rooms. Stays come from map data, and booking links open external sites.
          </p>
        </div>

        <Reveal>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
            {STAY_TYPES.map((stay) => {
              const Icon = stay.icon;
              return (
                <li key={stay.title}>
                  <Link href="/explore/hotels" className={cn("group flex items-center gap-4 p-4 transition-colors hover:bg-accent/50 sm:p-5", FOCUS_RING, "focus-visible:ring-offset-0 focus-visible:ring-inset")}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{stay.title}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{stay.description}</span>
                      <span className="mt-1 block text-xs text-muted-foreground sm:hidden">Good for: {stay.bestFor.toLowerCase()}</span>
                    </span>
                    <span className="hidden w-44 shrink-0 text-right text-xs leading-snug text-muted-foreground sm:block">
                      <span className="block font-medium text-foreground/70">Good for</span>
                      {stay.bestFor}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
