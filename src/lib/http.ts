import "server-only";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly provider?: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

interface FetchJsonOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  /** Extra attempts after the first, only for network errors, 429 and 5xx. */
  retries?: number;
  provider?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetch with a hard timeout and a small bounded retry. Third-party calls must go through this. */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { method = "GET", headers, body, timeoutMs = 12_000, retries = 1, provider = "upstream" } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method, headers, body, signal: controller.signal, cache: "no-store" });
      if (res.ok) return (await res.json()) as T;
      const retryable = res.status === 429 || res.status >= 500;
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      lastError = new UpstreamError(`${provider} responded ${res.status}${detail ? `: ${detail}` : ""}`, res.status, provider);
      if (!retryable) break;
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      lastError = new UpstreamError(aborted ? `${provider} timed out after ${timeoutMs}ms` : `${provider} is unreachable`, undefined, provider);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep(400 * (attempt + 1));
  }
  throw lastError;
}

// ───────────── In-memory TTL cache ─────────────

interface CacheEntry {
  value: unknown;
  expires: number;
}

const globalCache = globalThis as unknown as { __tmCache?: Map<string, CacheEntry> };
const store = (globalCache.__tmCache ??= new Map<string, CacheEntry>());
const MAX_ENTRIES = 800;

/** Memoises an async loader per key. Failed loads are not cached. */
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value as T;
  const value = await loader();
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
  store.set(key, { value, expires: now + ttlMs });
  return value;
}

// ───────────── Fixed-window rate limiter ─────────────

const globalLimits = globalThis as unknown as { __tmLimits?: Map<string, { count: number; reset: number }> };
const windows = (globalLimits.__tmLimits ??= new Map());

/** Returns true when the call is allowed. In-memory, per server instance. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = windows.get(key);
  if (!current || current.reset <= now) {
    if (windows.size > 5000) windows.clear();
    windows.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

export function osmUserAgent(): string {
  const contact = process.env.OSM_CONTACT?.trim();
  return `TripMateAI/0.1${contact ? ` (${contact})` : ""}`;
}
