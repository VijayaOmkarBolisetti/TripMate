"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { tripKey } from "@/hooks/use-trip";
import { api, errorMessage } from "@/lib/client/api";
import type { TripDTO, TripSummaryDTO } from "@/types";

export function DeleteTripDialog({ trip, open, onOpenChange, redirectTo }: { trip: { id: string; title: string } | null; open: boolean; onOpenChange: (open: boolean) => void; redirectTo?: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/trips/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      toast.success("Trip deleted");
      onOpenChange(false);
      if (redirectTo) router.push(redirectTo);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this trip?</AlertDialogTitle>
          <AlertDialogDescription>
            “{trip?.title}” will be removed from your trips, along with its itinerary, expenses and checklist. Any share link will stop working.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep trip</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={remove.isPending}
            onClick={(event) => {
              event.preventDefault();
              if (trip) remove.mutate(trip.id);
            }}
          >
            {remove.isPending ? <Loader2 className="animate-spin" /> : null} Delete trip
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ShareDialog({ tripId, open, onOpenChange, existingToken }: { tripId: string | null; open: boolean; onOpenChange: (open: boolean) => void; existingToken?: string | null }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const active = token ?? existingToken ?? null;
  const url = active && typeof window !== "undefined" ? `${window.location.origin}/share/${active}` : "";

  const refresh = () => {
    if (!tripId) return;
    queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
  };
  const create = useMutation({
    mutationFn: () => api<{ token: string }>(`/api/trips/${tripId}/share`, { method: "POST" }),
    onSuccess: (data) => {
      setToken(data.token);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const revoke = useMutation({
    mutationFn: () => api(`/api/trips/${tripId}/share`, { method: "DELETE" }),
    onSuccess: () => {
      setToken(null);
      queryClient.setQueryData<TripDTO>(tripKey(tripId!), (current) => (current ? { ...current, share: null } : current));
      toast.success("Share link turned off");
      onOpenChange(false);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the link and copy it manually.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setToken(null);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this itinerary</DialogTitle>
          <DialogDescription>Anyone with the link can view the itinerary and map, read-only. Your budget, expenses and checklist are never shared.</DialogDescription>
        </DialogHeader>
        {active ? (
          <div className="flex gap-2">
            <Input readOnly value={url} className="h-10" onFocus={(event) => event.target.select()} aria-label="Share link" />
            <Button size="lg" className="h-10" onClick={copy}>
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        ) : (
          <Button size="lg" className="h-10" onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? <Loader2 className="animate-spin" /> : <Link2 />} Create share link
          </Button>
        )}
        {active ? (
          <DialogFooter className="sm:justify-start">
            <Button variant="ghost" size="lg" className="text-destructive hover:text-destructive" onClick={() => revoke.mutate()} disabled={revoke.isPending}>
              {revoke.isPending ? <Loader2 className="animate-spin" /> : null} Turn off link
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function useDuplicateTrip() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (id: string) => api<{ trip: TripSummaryDTO }>(`/api/trips/${id}/duplicate`, { method: "POST" }),
    onSuccess: ({ trip }) => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      toast.success("Trip duplicated", { action: { label: "Open", onClick: () => router.push(`/trips/${trip.id}`) } });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
