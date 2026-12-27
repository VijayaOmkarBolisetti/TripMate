import { Compass } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-semibold", className)} aria-label="TripMate AI home">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Compass className="size-4.5" />
      </span>
      <span className="font-display text-lg tracking-tight">TripMate</span>
    </Link>
  );
}
