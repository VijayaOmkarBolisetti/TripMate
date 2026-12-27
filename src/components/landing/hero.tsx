import { ArrowRight, Check, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import { PlaceImage } from "@/components/common/place-image";
import { HeroSearch } from "@/components/landing/hero-search";
import { FOCUS_RING } from "@/components/landing/section-heading";
import { Button } from "@/components/ui/button";
import { HERO_PHOTO, HERO_POINTS, HERO_SUGGESTIONS, tripLink } from "@/constants/landing";
import { cn } from "@/lib/utils";

export function Hero({ photo }: { photo: string | null }) {
  return (
    // z-10 keeps the search dropdown above the sections that follow.
    <section aria-labelledby="hero-title" className="relative z-10">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-10 pb-14 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:pt-16 lg:pb-20">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            AI trip planner built on real map data
          </p>
          <h1 id="hero-title" className="mt-5 text-4xl leading-[1.06] font-semibold text-balance sm:text-5xl lg:text-6xl">
            Trips planned around real places, not guesswork.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Tell TripMate where you are going and for how long. It gathers real places from maps and arranges them into a day-by-day plan you can edit, budget and share.
          </p>

          <div className="mt-8 max-w-xl">
            <HeroSearch />
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
              <span className="text-muted-foreground">Try</span>
              {HERO_SUGGESTIONS.map((name) => (
                <Link key={name} href={tripLink(name)} className={cn("rounded-full border bg-card px-3 py-1 text-sm transition-colors hover:border-primary/40 hover:bg-accent", FOCUS_RING)}>
                  {name}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 px-5 text-[0.95rem]">
              <Link href="/trips/new">
                Start planning
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5 text-[0.95rem]">
              <Link href="#how-it-works">See how it works</Link>
            </Button>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {HERO_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-2">
                <Check className="size-4 text-primary" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <figure className="relative min-w-0">
          <PlaceImage
            src={photo}
            alt={HERO_PHOTO.alt}
            category="destination"
            priority
            sizes="(max-width: 1024px) 100vw, 620px"
            className="aspect-[4/3] w-full rounded-3xl shadow-xl ring-1 shadow-foreground/10 ring-foreground/5 sm:aspect-[16/10] lg:aspect-[4/5]"
          />
          <figcaption className="absolute bottom-4 left-4 inline-flex max-w-[calc(100%-2rem)] items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur-sm">
            <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden />
            <span className="truncate">{HERO_PHOTO.caption}</span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
