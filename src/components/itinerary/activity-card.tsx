"use client";

import { ArrowDown, ArrowUp, BadgeCheck, Car, CircleHelp, Clock, CloudRain, ExternalLink, Footprints, Lightbulb, Loader2, MoreHorizontal, Pencil, Shuffle, Trash2, UserRound, Wallet } from "lucide-react";
import { PlaceImage } from "@/components/common/place-image";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { categoryStyle } from "@/constants/categories";
import { formatMoney } from "@/constants/currencies";
import { formatDistance, formatDuration, formatMinutes } from "@/lib/dates";
import { mapsSearchUrl } from "@/lib/geo";
import { cn } from "@/lib/utils";
import type { ActivityDTO } from "@/types";

const STATUS = {
  VERIFIED: { label: "Verified place", icon: BadgeCheck, className: "text-success", help: "Matched to a real place in the map database. Location comes from that record." },
  UNVERIFIED: { label: "Unverified", icon: CircleHelp, className: "text-warning", help: "Suggested by AI but not found in the map database. No location is shown — check that it exists before you go." },
  USER: { label: "Added by you", icon: UserRound, className: "text-muted-foreground", help: "You added or edited this stop." },
} as const;

export function TravelLeg({ activity }: { activity: ActivityDTO }) {
  if (activity.travelMeters == null || activity.travelSeconds == null) return null;
  const Icon = activity.travelMode === "walking" ? Footprints : Car;
  return (
    <div className="flex items-center gap-2 py-1.5 pl-[1.4rem] text-xs text-muted-foreground" title={`Route from ${activity.travelSource ?? "routing provider"}`}>
      <span className="h-5 w-px bg-border" aria-hidden />
      <Icon className="size-3.5" />
      <span>
        {formatDuration(activity.travelSeconds)} · {formatDistance(activity.travelMeters)} {activity.travelMode === "walking" ? "walk" : "drive"}
      </span>
    </div>
  );
}

export interface ActivityCardActions {
  onSelect: () => void;
  onEdit: () => void;
  onSwap: () => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}

export function ActivityCard({ activity, index, total, selected, readOnly, busy, currency, actions }: { activity: ActivityDTO; index: number; total: number; selected: boolean; readOnly: boolean; busy: boolean; currency: string; actions: ActivityCardActions }) {
  const style = categoryStyle(activity.category);
  const status = STATUS[activity.sourceStatus];
  const StatusIcon = status.icon;
  const hasLocation = activity.latitude != null && activity.longitude != null;

  return (
    <article
      id={`activity-${activity.id}`}
      className={cn("relative flex gap-3 rounded-2xl border bg-card p-3 transition-shadow sm:gap-4 sm:p-4", selected ? "border-primary/60 shadow-md ring-2 ring-primary/15" : "hover:shadow-sm", busy && "opacity-60")}
    >
      <button type="button" onClick={actions.onSelect} disabled={!hasLocation} className="group shrink-0 self-start" aria-label={hasLocation ? `Show ${activity.name} on the map` : `${activity.name} has no map location`}>
        <span className="grid size-8 place-items-center rounded-full text-sm font-semibold text-white transition-transform group-enabled:group-hover:scale-110" style={{ background: hasLocation ? style.color : "var(--muted-foreground)" }}>
          {index + 1}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {activity.startTime ? (
                <span className="font-medium text-foreground tabular-nums">
                  {activity.startTime}
                  {activity.endTime ? `–${activity.endTime}` : ""}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <style.icon className="size-3" style={{ color: style.color }} /> {style.label}
              </span>
            </p>
            <h4 className="mt-0.5 font-sans text-base leading-snug font-semibold tracking-normal">{activity.name}</h4>
          </div>
          {!readOnly ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Actions for ${activity.name}`} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={actions.onEdit}>
                  <Pencil /> Edit details
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={actions.onSwap}>
                  <Shuffle /> Swap for another place
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={index === 0} onSelect={() => actions.onMove(-1)}>
                  <ArrowUp /> Move earlier
                </DropdownMenuItem>
                <DropdownMenuItem disabled={index === total - 1} onSelect={() => actions.onMove(1)}>
                  <ArrowDown /> Move later
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={actions.onRemove}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        {activity.description ? <p className="mt-1.5 text-sm leading-relaxed text-foreground/80">{activity.description}</p> : null}

        {activity.reasonToVisit ? (
          <p className="mt-2 flex gap-1.5 text-sm text-foreground/80">
            <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-sand" />
            <span>{activity.reasonToVisit}</span>
          </p>
        ) : null}
        {activity.rainAlternative ? (
          <p className="mt-2 flex gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs text-accent-foreground">
            <CloudRain className="mt-0.5 size-3.5 shrink-0" />
            <span>If it rains: {activity.rainAlternative}</span>
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          {activity.durationMinutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" /> {formatMinutes(activity.durationMinutes)}
            </span>
          ) : null}
          {activity.estimatedCost != null ? (
            <span className="inline-flex items-center gap-1" title={activity.sourceStatus === "USER" ? "Entered by you" : "Rough AI estimate for your whole party — not a confirmed price"}>
              <Wallet className="size-3.5" />
              {activity.estimatedCost === 0 ? "Free" : `${activity.sourceStatus === "USER" ? "" : "≈ "}${formatMoney(activity.estimatedCost, activity.currency ?? currency)}`}
              {activity.sourceStatus !== "USER" && activity.estimatedCost > 0 ? <span className="text-muted-foreground/70">est.</span> : null}
            </span>
          ) : null}
          {activity.recommendedVisitTime ? <span>Best: {activity.recommendedVisitTime}</span> : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <span className={cn("inline-flex cursor-help items-center gap-1 font-medium", status.className)}>
                <StatusIcon className="size-3.5" /> {status.label}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{status.help}</TooltipContent>
          </Tooltip>
          <a href={mapsSearchUrl(activity.name, activity.latitude, activity.longitude)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            Google Maps <ExternalLink className="size-3" />
          </a>
          {activity.wikipediaUrl ? (
            <a href={activity.wikipediaUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Wikipedia <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>
        {activity.openingHours ? <p className="mt-1.5 text-xs text-muted-foreground">Hours (per OpenStreetMap, may be out of date): {activity.openingHours}</p> : null}
      </div>

      {activity.imageUrl ? <PlaceImage src={activity.imageUrl} alt={activity.name} category={activity.category} sizes="112px" className="hidden size-24 shrink-0 rounded-xl sm:block" /> : null}
    </article>
  );
}
