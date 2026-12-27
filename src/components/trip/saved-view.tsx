"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, ExternalLink, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { DestinationSearch } from "@/components/common/destination-search";
import { PageSkeleton } from "@/components/common/page-skeleton";
import { PlaceImage } from "@/components/common/place-image";
import { EmptyState, ErrorState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/client/api";
import { mapsSearchUrl } from "@/lib/geo";
import type { GeoResult, SavedPlaceDTO } from "@/types";

type Response = { places: SavedPlaceDTO[] };

export function SavedView() {
  const queryClient = useQueryClient();
  const key = ["saved-places"];
  const { data, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: async () => (await api<Response>("/api/saved-places")).places });

  const save = useMutation({
    mutationFn: (place: GeoResult) =>
      api<Response>("/api/saved-places", {
        method: "POST",
        body: { kind: "destination", name: place.name, displayName: place.displayName, country: place.country ?? null, latitude: place.latitude, longitude: place.longitude, refKey: `${place.provider}:${place.providerRef}` },
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(key, response.places);
      toast.success("Saved");
    },
    onError: (mutationError) => toast.error(errorMessage(mutationError)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/saved-places/${id}`, { method: "DELETE" }),
    onSuccess: (_result, id) => queryClient.setQueryData<SavedPlaceDTO[]>(key, (places) => places?.filter((place) => place.id !== id)),
    onError: (mutationError) => toast.error(errorMessage(mutationError)),
  });

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState title="Your saved places could not be loaded" message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Your travel" title="Saved places" description="Destinations and spots you want to come back to." />
      <div className="max-w-xl">
        <DestinationSearch size="lg" onSelect={(place) => save.mutate(place)} placeholder="Save a destination for later" />
      </div>
      {data.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((place) => (
            <li key={place.id} className="flex flex-col overflow-hidden rounded-2xl border bg-card">
              <PlaceImage src={place.imageUrl} alt={place.name} category={place.kind === "destination" ? "destination" : "attraction"} className="aspect-[16/9]" />
              <div className="flex flex-1 flex-col p-4">
                <p className="truncate text-base font-semibold">{place.name}</p>
                <p className="truncate text-sm text-muted-foreground">{place.displayName ?? place.country ?? ""}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button asChild size="sm">
                    <Link href={`/trips/new?q=${encodeURIComponent(place.kind === "destination" ? place.name : (place.displayName ?? place.name))}`}>
                      <Sparkles /> Plan a trip
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={mapsSearchUrl(place.name, place.latitude, place.longitude)} target="_blank" rel="noreferrer">
                      Map <ExternalLink />
                    </a>
                  </Button>
                  <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Remove ${place.name}`} disabled={remove.isPending && remove.variables === place.id} onClick={() => remove.mutate(place.id)}>
                    {remove.isPending && remove.variables === place.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Bookmark}
          title="Nothing saved yet"
          description="Search above to save a destination, or use the bookmark on any place while exploring."
          action={
            <Button asChild variant="outline" size="lg" className="h-10">
              <Link href="/explore/hidden-gems">
                <Plus /> Explore hidden gems
              </Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
