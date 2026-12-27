import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Optimistic gate only: sends visitors without a session cookie to the login page.
// Real authorisation happens in every API route (see lib/api.ts → requireUserId).
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  const signedIn = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (signedIn) return NextResponse.next();
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/trips/:path*", "/saved/:path*"],
};
