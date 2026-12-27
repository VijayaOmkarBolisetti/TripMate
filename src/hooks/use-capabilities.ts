"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client/api";

export interface ClientCapabilities {
  ai: "anthropic" | "gemini" | "rules";
  places: "google" | "osm";
  routing: "google" | "osrm";
  transitRouting: boolean;
  weather: string;
  currency: string;
  googleSignIn: boolean;
  hotelBooking: boolean;
  ticketBooking: boolean;
}

/** Which integrations the server has configured, so the UI can label data sources honestly. */
export function useCapabilities() {
  return useQuery({ queryKey: ["capabilities"], queryFn: () => api<ClientCapabilities>("/api/capabilities"), staleTime: 10 * 60_000 });
}
