import { Check } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { TRAVELLER_SCENARIOS } from "@/constants/landing";

/**
 * Stands in for a testimonials block. We have no customer reviews, so these are
 * use cases, labelled as illustrative, with no names, quotes or ratings.
 */
export function TravellerScenarios() {
  return (
    <section aria-labelledby="scenarios-title" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">In practice</p>
          <h2 id="scenarios-title" className="mt-2 text-3xl leading-tight font-semibold text-balance sm:text-4xl">
            How travellers use TripMate
          </h2>
        </div>
        <p className="w-fit rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">Illustrative examples, not customer reviews</p>
      </div>
      <Reveal className="mt-8 grid gap-4 md:grid-cols-3">
        {TRAVELLER_SCENARIOS.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.scenario} className="flex flex-col rounded-2xl border bg-card p-6 shadow-xs">
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-xl leading-snug font-semibold">{item.scenario}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.need}</p>
              <p className="mt-5 border-t pt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">What TripMate does</p>
              <ul className="mt-3 space-y-2">
                {item.outcomes.map((outcome) => (
                  <li key={outcome} className="flex items-start gap-2 text-sm leading-snug">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    {outcome}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </Reveal>
    </section>
  );
}
