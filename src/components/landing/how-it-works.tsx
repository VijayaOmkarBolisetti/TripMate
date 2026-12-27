import { Reveal } from "@/components/landing/reveal";
import { HOW_IT_WORKS } from "@/constants/landing";

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 border-y bg-secondary/50 py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">How it works</p>
          <h2 id="how-title" className="mt-2 text-3xl leading-tight font-semibold text-balance sm:text-4xl">
            From a rough idea to a plan you can follow
          </h2>
        </div>
        <Reveal>
          <ol className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="relative flex gap-4 lg:block">
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="grid size-12 place-items-center rounded-2xl border bg-card text-primary shadow-xs">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    {/* Connector to the next step, desktop only. */}
                    {index < HOW_IT_WORKS.length - 1 ? <span className="hidden h-px flex-1 bg-border lg:block" aria-hidden /> : null}
                  </div>
                  <div className="min-w-0 lg:mt-5 lg:pr-4">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground tabular-nums">Step {index + 1}</p>
                    <h3 className="mt-1 text-xl leading-snug font-semibold">{step.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Reveal>
      </div>
    </section>
  );
}
