import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { rateLimit, UpstreamError } from "@/lib/http";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "error",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const notFound = (what = "Resource") => new ApiError(404, `${what} not found`, "not_found");

/** Wraps a route handler with uniform JSON errors and logging. */
export function route<Args extends unknown[]>(handler: (request: Request, ...args: Args) => Promise<Response | object>) {
  return async (request: Request, ...args: Args): Promise<Response> => {
    try {
      const result = await handler(request, ...args);
      return result instanceof Response ? result : NextResponse.json(result);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
      }
      if (error instanceof z.ZodError) {
        const first = error.issues[0];
        const path = first?.path.join(".");
        return NextResponse.json(
          { error: `${path ? `${path}: ` : ""}${first?.message ?? "Invalid request"}`, code: "validation", issues: error.issues },
          { status: 400 },
        );
      }
      if (error instanceof UpstreamError) {
        console.error(`[upstream] ${request.method} ${new URL(request.url).pathname}: ${error.message}`);
        return NextResponse.json(
          { error: `A data provider is unavailable right now (${error.provider ?? "upstream"}). Please try again.`, code: "upstream" },
          { status: 502 },
        );
      }
      console.error(`[api] ${request.method} ${new URL(request.url).pathname}`, error);
      const message =
        error instanceof Error && error.message.includes("DATABASE_URL")
          ? "The database is not configured. Set DATABASE_URL in .env."
          : "Something went wrong on our side.";
      return NextResponse.json({ error: message, code: "internal" }, { status: 500 });
    }
  };
}

export async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new ApiError(401, "Please sign in to continue", "unauthorized");
  return id;
}

export async function optionalUserId(): Promise<string | undefined> {
  const session = await auth();
  return session?.user?.id;
}

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    throw new ApiError(400, "Request body must be JSON", "bad_json");
  }
  return schema.parse(json);
}

export function parseQuery<T extends z.ZodType>(request: Request, schema: T): z.infer<T> {
  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  return schema.parse(params);
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Throws 429 when the caller exceeds `limit` calls per window for this bucket. */
export function enforceRateLimit(request: Request, bucket: string, limit: number, windowMs = 60_000, subject?: string) {
  if (!rateLimit(`${bucket}:${subject ?? clientKey(request)}`, limit, windowMs)) {
    throw new ApiError(429, "Too many requests. Please slow down and try again shortly.", "rate_limited");
  }
}

export const uuidParam = z.uuid("Invalid id");
export const latSchema = z.coerce.number().min(-90).max(90);
export const lngSchema = z.coerce.number().min(-180).max(180);
