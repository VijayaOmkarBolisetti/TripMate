import Image from "next/image";
import { categoryStyle } from "@/constants/categories";
import { cn } from "@/lib/utils";

const OPTIMIZABLE = /^https:\/\/(upload|commons|thumb)\.wikimedia\.org\//;

/**
 * Photo of a place when the provider has one; otherwise a neutral tile with the category icon.
 * We never show a stock photo that is not of the place itself.
 */
export function PlaceImage({ src, alt, category, className, sizes = "(max-width: 768px) 100vw, 400px", priority }: { src?: string | null; alt: string; category?: string; className?: string; sizes?: string; priority?: boolean }) {
  const style = categoryStyle(category);
  const Icon = style.icon;
  if (!src) {
    return (
      <div className={cn("relative grid place-items-center overflow-hidden bg-muted", className)} role="img" aria-label={`${alt} — no photo available`}>
        <Icon className="size-8 opacity-40" style={{ color: style.color }} />
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {OPTIMIZABLE.test(src) && !src.includes("Special:FilePath") ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </div>
  );
}
