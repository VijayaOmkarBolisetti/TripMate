import Link from "next/link";
import { PlaceImage } from "@/components/common/place-image";
import type { LandingImages } from "@/components/landing/images";
import { Reveal } from "@/components/landing/reveal";
import { FOCUS_RING, SectionHeading } from "@/components/landing/section-heading";
import { INSPIRATION, tripLink } from "@/constants/landing";
import { cn } from "@/lib/utils";

/** Editorial layout: one lead story with a large photo, the rest as a compact list. */
export function Inspiration({ images }: { images: LandingImages }) {
  const [lead, ...rest] = INSPIRATION;
  return (
    <section aria-labelledby="inspiration-title" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
      <SectionHeading id="inspiration-title" eyebrow="Travel inspiration" title="Ideas to start a plan from" description="Short trip ideas you can turn into a full itinerary in a few minutes." />
      <Reveal className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
        <article>
          <Link href={tripLink(lead.place)} className={cn("group block rounded-2xl", FOCUS_RING)}>
            <span className="block overflow-hidden rounded-2xl shadow-sm">
              <PlaceImage
                src={images[lead.wiki]}
                alt={`Photo of ${lead.place}`}
                category={lead.category}
                sizes="(max-width: 1024px) 100vw, 680px"
                className="aspect-[16/10] w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </span>
            <span className="mt-5 block text-xs font-semibold tracking-[0.14em] text-primary uppercase">{lead.kicker}</span>
            <h3 className="mt-1.5 text-2xl leading-tight font-semibold group-hover:text-primary sm:text-3xl">{lead.title}</h3>
            <span className="mt-2 block max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">{lead.summary}</span>
            <span className="mt-3 inline-block text-sm font-medium text-primary group-hover:underline group-hover:underline-offset-4">Plan this trip</span>
          </Link>
        </article>

        <ul className="divide-y border-y lg:self-start">
          {rest.map((idea) => (
            <li key={idea.title}>
              <article>
                <Link href={tripLink(idea.place)} className={cn("group flex items-center gap-4 rounded-xl py-5", FOCUS_RING)}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold tracking-[0.14em] text-primary uppercase">{idea.kicker}</span>
                    <h3 className="mt-1 text-xl leading-snug font-semibold group-hover:text-primary">{idea.title}</h3>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{idea.summary}</span>
                  </span>
                  <PlaceImage src={images[idea.wiki]} alt={`Photo of ${idea.place}`} category={idea.category} sizes="128px" className="size-24 shrink-0 rounded-xl sm:size-28" />
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
