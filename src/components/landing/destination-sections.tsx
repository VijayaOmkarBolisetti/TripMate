import { ArrowUpRight, Gem } from "lucide-react";
import Link from "next/link";
import { PlaceImage } from "@/components/common/place-image";
import type { LandingImages } from "@/components/landing/images";
import { Reveal } from "@/components/landing/reveal";
import { FOCUS_RING, SectionHeading } from "@/components/landing/section-heading";
import { HIDDEN_GEMS, POPULAR_DESTINATIONS, TRENDING_DESTINATIONS, hiddenGemLink, tripLink, type LandingPlace } from "@/constants/landing";
import { cn } from "@/lib/utils";

const SECTION = "mx-auto max-w-7xl px-4 sm:px-6";
const SCRIM = "pointer-events-none absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent";

/** Photo card with the name over a dark scrim. */
function OverlayCard({ place, src, className, sizes, large }: { place: LandingPlace; src: string | null; className?: string; sizes: string; large?: boolean }) {
  return (
    <Link href={tripLink(place.name)} className={cn("group relative block overflow-hidden rounded-2xl bg-muted shadow-sm transition-shadow hover:shadow-lg", FOCUS_RING, className)}>
      <PlaceImage src={src} alt={`${place.name}, ${place.region}`} category={place.category} sizes={sizes} className="absolute inset-0 h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />
      <span className={SCRIM} aria-hidden />
      <span className="absolute inset-x-0 bottom-0 block p-4 text-white sm:p-5">
        <span className="block text-xs font-medium text-white/80">{place.region}</span>
        <span className={cn("font-display mt-0.5 block leading-tight font-semibold", large ? "text-2xl sm:text-3xl" : "text-xl")}>{place.name}</span>
        <span className={cn("mt-1.5 text-sm leading-snug text-white/85", large ? "block max-w-md" : "hidden sm:block")}>{place.blurb}</span>
      </span>
      <span className="absolute top-3 right-3 grid size-8 place-items-center rounded-full bg-white/90 text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
        <ArrowUpRight className="size-4" />
      </span>
    </Link>
  );
}

/** One large feature card beside a 2×2 of smaller ones. */
export function PopularDestinations({ images }: { images: LandingImages }) {
  const [feature, ...rest] = POPULAR_DESTINATIONS;
  return (
    <section aria-labelledby="popular-title" className={cn(SECTION, "py-14 sm:py-16")}>
      <SectionHeading
        id="popular-title"
        eyebrow="Popular destinations"
        title="Classics that earn their reputation"
        description="Well-loved places with plenty to fill every day. Pick one and we will open the planner with it."
        action={{ href: "/trips/new", label: "Plan somewhere else" }}
      />
      <Reveal className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2">
        <OverlayCard place={feature} src={images[feature.wiki]} large sizes="(max-width: 1024px) 100vw, 640px" className="col-span-2 aspect-[4/3] sm:aspect-[16/9] lg:row-span-2 lg:aspect-auto lg:min-h-[30rem]" />
        {rest.map((place) => (
          <OverlayCard key={place.name} place={place} src={images[place.wiki]} sizes="(max-width: 1024px) 50vw, 320px" className="aspect-[4/5] sm:aspect-[4/3] lg:aspect-auto" />
        ))}
      </Reveal>
    </section>
  );
}

/** Compact portrait cards in a swipeable row on small screens, a single row on desktop. */
export function TrendingDestinations({ images }: { images: LandingImages }) {
  return (
    <section aria-labelledby="trending-title" className="py-14 sm:py-16">
      <div className={SECTION}>
        <SectionHeading
          id="trending-title"
          eyebrow="Trending destinations"
          title="On our shortlist right now"
          description="An editor's pick of places worth a look this season, in India and a short flight away."
        />
      </div>
      <Reveal className="mx-auto mt-6 max-w-7xl">
        <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-2 pb-3 [scrollbar-width:thin] sm:gap-4 sm:px-6 lg:grid lg:grid-cols-6 lg:overflow-visible lg:pb-2">
          {TRENDING_DESTINATIONS.map((place) => (
            <li key={place.name} className="w-40 shrink-0 snap-start sm:w-48 lg:w-auto">
              <Link href={tripLink(place.name)} className={cn("group block rounded-2xl", FOCUS_RING)}>
                <span className="block overflow-hidden rounded-2xl shadow-sm transition-shadow group-hover:shadow-md">
                  <PlaceImage src={images[place.wiki]} alt={`${place.name}, ${place.region}`} category={place.category} sizes="200px" className="aspect-[3/4] w-full transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />
                </span>
                <span className="mt-3 block font-display text-lg leading-tight font-semibold group-hover:text-primary">{place.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{place.region}</span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground">{place.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

/** Horizontal cards on a tinted band: photo on the left, copy on the right. */
export function HiddenGems({ images }: { images: LandingImages }) {
  return (
    <section aria-labelledby="gems-title" className="bg-brand-soft/60 py-14 sm:py-16">
      <div className={SECTION}>
        <SectionHeading
          id="gems-title"
          eyebrow="Hidden gems"
          title="Lesser-known places, well worth the detour"
          description="Quieter corners that rarely make the first page of a guidebook. Open one to see what is around it."
          action={{ href: "/explore/hidden-gems", label: "Find hidden gems" }}
        />
        <Reveal className="mt-8 grid gap-4 md:grid-cols-2">
          {HIDDEN_GEMS.map((place) => (
            <Link
              key={place.name}
              href={hiddenGemLink(place.name)}
              className={cn("group flex overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow hover:shadow-md", FOCUS_RING)}
            >
              <PlaceImage src={images[place.wiki]} alt={`${place.name}, ${place.region}`} category={place.category} sizes="(max-width: 768px) 40vw, 240px" className="min-h-36 w-32 shrink-0 self-stretch sm:w-48" />
              <span className="flex min-w-0 flex-1 flex-col justify-center p-4 sm:p-5">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                  <Gem className="size-3" aria-hidden />
                  Hidden gem
                </span>
                <span className="mt-2.5 block font-display text-xl leading-tight font-semibold group-hover:text-primary">{place.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{place.region}</span>
                <span className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{place.blurb}</span>
              </span>
            </Link>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
