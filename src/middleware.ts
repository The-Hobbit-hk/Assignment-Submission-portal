import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";
import { getClientIp, rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

const { auth } = NextAuth(authConfig);

function rateLimitResponse(retryAfterSec?: number) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (retryAfterSec) {
    headers["Retry-After"] = String(retryAfterSec);
  }
  return new Response(
    JSON.stringify({
      error: "Too many requests. Please try again later.",
    }),
    { status: 429, headers }
  );
}

function checkPostRateLimit(pathname: string, headers: Headers) {
  if (/^\/api\/events\/[^/]+\/public-register$/.test(pathname)) {
    const ip = getClientIp(headers);
    return rateLimit(
      `event-register:${ip}`,
      RATE_LIMITS.register.limit,
      RATE_LIMITS.register.windowMs
    );
  }

  if (pathname === "/api/auth/callback/credentials") {
    const ip = getClientIp(headers);
    return rateLimit(
      `login-ip:${ip}`,
      RATE_LIMITS.loginIp.limit,
      RATE_LIMITS.loginIp.windowMs
    );
  }

  if (pathname === "/api/auth/forgot-password") {
    const ip = getClientIp(headers);
    return rateLimit(
      `forgot-password-ip:${ip}`,
      RATE_LIMITS.forgotPasswordIp.limit,
      RATE_LIMITS.forgotPasswordIp.windowMs
    );
  }

  if (pathname === "/api/auth/reset-password") {
    const ip = getClientIp(headers);
    return rateLimit(
      `reset-password-ip:${ip}`,
      RATE_LIMITS.resetPasswordIp.limit,
      RATE_LIMITS.resetPasswordIp.windowMs
    );
  }

  return { success: true as const };
}

const PUBLIC_PREFIXES = [
  "/about",
  "/resources",
  "/events",
  "/calendar",
  "/council",
  "/contact",
  "/clubs",
  "/sponsorship",
];

function isPublicContentRoute(pathname: string) {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Auth.js / NextAuth session cookies (secure and non-secure hosts). */
function hasSessionCookie(req: NextRequest): boolean {
  return Boolean(
    req.cookies.get("authjs.session-token")?.value ||
      req.cookies.get("__Secure-authjs.session-token")?.value ||
      req.cookies.get("next-auth.session-token")?.value ||
      req.cookies.get("__Secure-next-auth.session-token")?.value
  );
}

function isAuthRoute(pathname: string) {
  return (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password"
  );
}

/**
 * Anonymous public / auth / public-API traffic skips NextAuth JWT work.
 * Logged-in users (session cookie present) still run auth for home → dashboard redirect.
 */
function canSkipAuth(req: NextRequest): boolean {
  if (hasSessionCookie(req)) return false;

  const pathname = req.nextUrl.pathname;
  if (pathname === "/") return true;
  if (isPublicContentRoute(pathname)) return true;
  if (isAuthRoute(pathname)) return true;
  if (pathname.startsWith("/api/auth")) return true;
  if (pathname === "/api/contact") return true;
  return false;
}

function checkGetScrapeLimit(pathname: string, headers: Headers) {
  if (pathname !== "/login" && pathname !== "/clubs/scores") {
    return { success: true as const };
  }
  const ip = getClientIp(headers);
  return rateLimit(
    `scrape-get:${pathname}:${ip}`,
    RATE_LIMITS.scrapeGet.limit,
    RATE_LIMITS.scrapeGet.windowMs
  );
}

const withAuth = auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const pathname = nextUrl.pathname;

  if (req.method === "POST") {
    const limited = checkPostRateLimit(pathname, req.headers);
    if (!limited.success) {
      return rateLimitResponse(limited.retryAfterSec);
    }
  }

  if (req.method === "GET") {
    const limited = checkGetScrapeLimit(pathname, req.headers);
    if (!limited.success) {
      return rateLimitResponse(limited.retryAfterSec);
    }
  }

  const isHome = pathname === "/";
  const isPublicRoute = isHome || isPublicContentRoute(pathname);

  const isApiAuthRoute = pathname.startsWith("/api/auth");
  const isPublicApiRoute = pathname === "/api/contact";

  if (isApiAuthRoute || isPublicApiRoute) {
    return;
  }

  if (isPublicRoute) {
    if (isLoggedIn && isHome) {
      return Response.redirect(new URL("/dashboard", nextUrl));
    }
    return;
  }

  if (isAuthRoute(pathname)) {
    if (isLoggedIn) {
      return Response.redirect(new URL("/dashboard", nextUrl));
    }
    return;
  }

  if (!isLoggedIn) {
    const loginUrl = new URL("/login", nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return Response.redirect(loginUrl);
  }
});

export default function middleware(req: NextRequest) {
  if (req.method === "POST") {
    const limited = checkPostRateLimit(req.nextUrl.pathname, req.headers);
    if (!limited.success) {
      return rateLimitResponse(limited.retryAfterSec);
    }
  }

  if (req.method === "GET") {
    const limited = checkGetScrapeLimit(req.nextUrl.pathname, req.headers);
    if (!limited.success) {
      return rateLimitResponse(limited.retryAfterSec);
    }
  }

  if (canSkipAuth(req)) {
    return NextResponse.next();
  }

  // NextAuth middleware typing expects AppRouteHandlerFnContext; Edge middleware does not.
  return (withAuth as (request: NextRequest) => ReturnType<typeof withAuth>)(req);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
