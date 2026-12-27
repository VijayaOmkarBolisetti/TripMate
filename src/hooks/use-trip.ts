"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/client/api";
import type { TripDTO, TripSummaryDTO } from "@/types";

export const tripKey = (id: string) => ["trip", id] as const;

export function useTrip(id: string) {
  return useQuery({ queryKey: tripKey(id), queryFn: async () => (await api<{ trip: TripDTO }>(`/api/trips/${id}`)).trip });
}

export function useSharedTrip(token: string) {
  return useQuery({ queryKey: ["shared-trip", token], queryFn: async () => (await api<{ trip: TripDTO }>(`/api/share/${token}`)).trip });
}

export function useTrips() {
  return useQuery({ queryKey: ["trips"], queryFn: async () => (await api<{ trips: TripSummaryDTO[] }>("/api/trips")).trips });
}

interface TripResponse {
  trip: TripDTO;
  warnings?: string[];
}

/**
 * Runs an itinerary mutation whose response contains the updated trip, then swaps it into the cache.
 * Budget totals depend on activity estimates, so the budget query is invalidated too.
 */
export function useTripAction<TVariables>(tripId: string, request: (variables: TVariables) => Promise<TripResponse>, options: { success?: string | ((response: TripResponse) => string | null) } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (response) => {
      queryClient.setQueryData(tripKey(tripId), response.trip);
      queryClient.invalidateQueries({ queryKey: ["budget", tripId] });
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      const message = typeof options.success === "function" ? options.success(response) : options.success;
      if (message) toast.success(message);
      for (const warning of response.warnings ?? []) toast.warning(warning, { duration: 12_000 });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
