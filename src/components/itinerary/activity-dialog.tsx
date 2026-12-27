"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { DestinationSearch } from "@/components/common/destination-search";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_STYLES } from "@/constants/categories";
import type { ActivityDTO, DayDTO } from "@/types";

const time = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24h time")]);
const formSchema = z
  .object({
    dayId: z.string().min(1),
    name: z.string().trim().min(1, "Give the activity a name").max(160),
    category: z.string().min(1),
    startTime: time,
    endTime: time,
    estimatedCost: z.string().regex(/^\d*\.?\d*$/, "Numbers only"),
    description: z.string().max(1000),
  })
  .refine((value) => !value.startTime || !value.endTime || value.endTime > value.startTime, { path: ["endTime"], message: "End time must be after the start time" });

type FormValues = z.infer<typeof formSchema>;

export interface ActivityFormResult {
  dayId: string;
  name: string;
  category: string;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  estimatedCost: number | null;
  description: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
}

export interface ActivityDraft {
  dayId: string;
  activity?: ActivityDTO;
  /** Pre-filled location, e.g. from a click on the map. */
  location?: { latitude: number; longitude: number; name?: string; address?: string };
}

const EDITABLE_CATEGORIES = ["attraction", "museum", "viewpoint", "nature", "beach", "waterfall", "temple", "market", "trail", "hidden_gem", "restaurant", "cafe", "street_food", "activity", "hotel", "other"];

function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

export function ActivityDialog({ draft, days, currency, pending, onClose, onSubmit }: { draft: ActivityDraft | null; days: DayDTO[]; currency: string; pending: boolean; onClose: () => void; onSubmit: (result: ActivityFormResult, activityId?: string) => void }) {
  const editing = draft?.activity;
  const [location, setLocation] = useState<{ latitude: number; longitude: number; address?: string } | null>(null);
  const [locationTouched, setLocationTouched] = useState(false);
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { dayId: "", name: "", category: "activity", startTime: "", endTime: "", estimatedCost: "", description: "" } });
  const { errors } = form.formState;

  useEffect(() => {
    if (!draft) return;
    const activity = draft.activity;
    form.reset({
      dayId: draft.dayId,
      name: activity?.name ?? draft.location?.name ?? "",
      category: activity?.category ?? "activity",
      startTime: activity?.startTime ?? "",
      endTime: activity?.endTime ?? "",
      estimatedCost: activity?.estimatedCost != null ? String(activity.estimatedCost) : "",
      description: activity?.description ?? "",
    });
    setLocationTouched(Boolean(draft.location));
    setLocation(
      draft.location
        ? { latitude: draft.location.latitude, longitude: draft.location.longitude, address: draft.location.address }
        : activity?.latitude != null && activity.longitude != null
          ? { latitude: activity.latitude, longitude: activity.longitude, address: activity.address ?? undefined }
          : null,
    );
  }, [draft, form]);

  const submit = form.handleSubmit((values) => {
    const duration = values.startTime && values.endTime ? minutesBetween(values.startTime, values.endTime) : null;
    onSubmit(
      {
        dayId: values.dayId,
        name: values.name,
        category: values.category,
        startTime: values.startTime || null,
        endTime: values.endTime || null,
        durationMinutes: duration ?? editing?.durationMinutes ?? null,
        estimatedCost: values.estimatedCost ? Number(values.estimatedCost) : null,
        description: values.description.trim() || null,
        // Only send a location when the user set or changed it, so verified places keep their status.
        ...(locationTouched ? { latitude: location?.latitude ?? null, longitude: location?.longitude ?? null, address: location?.address ?? null } : {}),
      },
      editing?.id,
    );
  });

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit activity" : "Add an activity"}</DialogTitle>
          <DialogDescription>{editing ? "Your changes are kept when other days are regenerated." : "Add your own stop. Search for a place to pin it on the map and include it in routes."}</DialogDescription>
        </DialogHeader>
        <form id="activity-form" onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="activity-name">Name</Label>
            <Input id="activity-name" className="h-10" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label>Location</Label>
            <DestinationSearch
              placeholder="Search a place to pin it (optional)"
              keepValue
              value={location?.address ?? ""}
              onSelect={(place) => {
                setLocation({ latitude: place.latitude, longitude: place.longitude, address: place.displayName });
                setLocationTouched(true);
                if (!form.getValues("name")) form.setValue("name", place.name);
              }}
              onClear={() => {
                setLocation(null);
                setLocationTouched(true);
              }}
            />
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="size-3" />
              {location ? `Pinned at ${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` : "No map location — this stop will not appear on the map or in routes."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="activity-day">Day</Label>
              <Select value={form.watch("dayId")} onValueChange={(value) => form.setValue("dayId", value)}>
                <SelectTrigger id="activity-day" className="h-10! w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {days.map((day) => (
                    <SelectItem key={day.id} value={day.id}>
                      Day {day.dayNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="activity-category">Type</Label>
              <Select value={form.watch("category")} onValueChange={(value) => form.setValue("category", value)}>
                <SelectTrigger id="activity-category" className="h-10! w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {EDITABLE_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {CATEGORY_STYLES[category]?.label ?? category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="activity-start">Starts</Label>
              <Input id="activity-start" type="time" className="h-10" {...form.register("startTime")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="activity-end">Ends</Label>
              <Input id="activity-end" type="time" className="h-10" aria-invalid={Boolean(errors.endTime)} {...form.register("endTime")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="activity-cost">Cost ({currency})</Label>
              <Input id="activity-cost" inputMode="decimal" className="h-10" placeholder="0" aria-invalid={Boolean(errors.estimatedCost)} {...form.register("estimatedCost")} />
            </div>
          </div>
          {errors.endTime ? <p className="text-xs text-destructive">{errors.endTime.message}</p> : null}
          {errors.estimatedCost ? <p className="text-xs text-destructive">{errors.estimatedCost.message}</p> : null}

          <div className="space-y-1.5">
            <Label htmlFor="activity-notes">Notes</Label>
            <Textarea id="activity-notes" rows={3} {...form.register("description")} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" size="lg" className="h-10" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="activity-form" size="lg" className="h-10" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {editing ? "Save changes" : "Add activity"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
