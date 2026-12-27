"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { api, qs } from "@/lib/client/api";
import type { GeoResult } from "@/types";

/**
 * Resolves a `?q=Place name` query parameter to a real place (first autocomplete result).
 * Lets other pages deep-link, e.g. /explore/hidden-gems?q=Hampi or /trips/new?q=Kyoto.
 * Must be used under a <Suspense> boundary (it reads search params).
 */
export function usePlaceFromQuery(param = "q") {
  const name = useSearchParams().get(param)?.trim() ?? "";
  const query = useQuery({
    queryKey: ["place-from-query", name],
    queryFn: async () => (await api<{ results: GeoResult[] }>(`/api/places/autocomplete?${qs({ q: name })}`)).results[0] ?? null,
    enabled: name.length >= 2,
    staleTime: Infinity,
  });
  return { name, place: query.data ?? null, isLoading: name.length >= 2 && query.isLoading };
}
