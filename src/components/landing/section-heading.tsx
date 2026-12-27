import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const FOCUS_RING = "outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  action?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{eyebrow}</p>
        <h2 id={id} className="mt-2 text-3xl leading-tight font-semibold text-balance sm:text-4xl">
          {title}
        </h2>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{description}</p> : null}
      </div>
      {action ? <TextLink href={action.href}>{action.label}</TextLink> : null}
    </div>
  );
}

export function TextLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("group/link inline-flex shrink-0 items-center gap-1.5 rounded-md text-sm font-medium text-primary hover:underline hover:underline-offset-4", FOCUS_RING, className)}>
      {children}
      <ArrowRight className="size-4 transition-transform group-hover/link:translate-x-0.5" aria-hidden />
    </Link>
  );
}
