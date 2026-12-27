import "server-only";
import { cacheLife } from "next/cache";
import { LANDING_WIKI_TITLES } from "@/constants/landing";
import { wikiImage } from "@/services/places/wikipedia";

/** Wikipedia article title → lead photo URL (null when the article has no usable photo). */
export type LandingImages = Record<string, string | null>;

const BATCH = 4;

/**
 * Real photos for every landing section, resolved once and cached so the page prerenders statically.
 * Requests go out in small parallel batches: Wikipedia throttles anonymous clients that fire
 * dozens of calls at once, and a throttled call would leave a card without its photo.
 */
export async function getLandingImages(): Promise<LandingImages> {
  "use cache";
  cacheLife("days");

  const titles = [...new Set(LANDING_WIKI_TITLES)];
  const images: LandingImages = {};
  for (let start = 0; start < titles.length; start += BATCH) {
    const batch = titles.slice(start, start + BATCH);
    const urls = await Promise.all(batch.map((title) => wikiImage(title, 960)));
    batch.forEach((title, index) => {
      images[title] = urls[index];
    });
  }
  return images;
}
