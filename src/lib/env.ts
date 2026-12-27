import "server-only";

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Server-side environment access. Never import this from client components. */
export const env = {
  get databaseUrl() {
    return read("DATABASE_URL");
  },
  get geminiKey() {
    return read("GEMINI_API_KEY") ?? read("GOOGLE_API_KEY");
  },
  get geminiModel() {
    return read("GEMINI_MODEL");
  },
  get anthropicKey() {
    return read("ANTHROPIC_API_KEY");
  },
  get anthropicModel() {
    return read("ANTHROPIC_MODEL") ?? "claude-opus-5-6";
  },
  get googleMapsServerKey() {
    return read("GOOGLE_MAPS_SERVER_API_KEY");
  },
  get googleOAuth() {
    const id = read("AUTH_GOOGLE_ID");
    const secret = read("AUTH_GOOGLE_SECRET");
    return id && secret ? { id, secret } : undefined;
  },
  get osmContact() {
    return read("OSM_CONTACT");
  },
};

export type AiProviderName = "anthropic" | "gemini" | "rules";

/** Which integrations are live. Sent to the client so the UI can label data sources honestly. */
export function getCapabilities() {
  const ai: AiProviderName = env.anthropicKey ? "anthropic" : env.geminiKey ? "gemini" : "rules";
  return {
    ai,
    places: env.googleMapsServerKey ? ("google" as const) : ("osm" as const),
    routing: env.googleMapsServerKey ? ("google" as const) : ("osrm" as const),
    transitRouting: Boolean(env.googleMapsServerKey),
    weather: "open-meteo" as const,
    currency: "open.er-api.com" as const,
    googleSignIn: Boolean(env.googleOAuth),
    hotelBooking: false,
    ticketBooking: false,
  };
}

export type Capabilities = ReturnType<typeof getCapabilities>;
