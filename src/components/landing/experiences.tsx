import Link from "next/link";
import { PlaceImage } from "@/components/common/place-image";
import type { LandingImages } from "@/components/landing/images";
import { Reveal } from "@/components/landing/reveal";
import { FOCUS_RING, SectionHeading } from "@/components/landing/section-heading";
import { EXPERIENCES } from "@/constants/landing";
import { cn } from "@/lib/utils";

/** Theme tiles: the first is double-width so seven tiles fill two even rows on desktop. */
export function Experiences({ images }: { images: LandingImages }) {
  return (
    <section aria-labelledby="experiences-title" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
      <SectionHeading
        id="experiences-title"
        eyebrow="Travel experiences"
        title="Start from the kind of trip you want"
        description="Not sure where yet? Choose a theme and shape the plan around it."
        action={{ href: "/trips/new", label: "Create a trip" }}
      />
      <Reveal className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {EXPERIENCES.map((experience, index) => {
          const Icon = experience.icon;
          return (
            <Link
              key={experience.title}
              href="/trips/new"
              className={cn(
                "group relative block h-40 overflow-hidden rounded-2xl bg-muted shadow-sm transition-shadow hover:shadow-lg sm:h-48",
                index === 0 && "col-span-2",
                // Seven tiles leave a gap in a two-column grid, so the last one spans the row below desktop width.
                index === EXPERIENCES.length - 1 && "max-lg:col-span-2",
                FOCUS_RING,
              )}
            >
              <PlaceImage
                src={images[experience.wiki]}
                alt={`Photo of ${experience.photoOf}`}
                category={experience.category}
                sizes={index === 0 ? "(max-width: 1024px) 100vw, 640px" : "(max-width: 1024px) 50vw, 320px"}
                className="absolute inset-0 h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
              />
              <span className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/75 via-black/20 to-transparent" aria-hidden />
              <span className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 text-white">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur-sm">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="font-display block text-lg leading-tight font-semibold">{experience.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-white/85">{experience.blurb}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </Reveal>
    </section>
  );
}
