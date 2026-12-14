import { NextResponse } from "next/server";
import { getClientIp, rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

/** Caps heavy reporting exports per user (IP fallback) to protect Hobby Active CPU. */
export function reportingExportLimited(
  request: Request,
  userId: string | undefined | null
): NextResponse | null {
  const ip = getClientIp(request.headers);
  const key = userId ? `export:user:${userId}` : `export:ip:${ip}`;
  const result = rateLimit(
    key,
    RATE_LIMITS.reportingExport.limit,
    RATE_LIMITS.reportingExport.windowMs
  );
  if (result.success) return null;

  const headers: Record<string, string> = {};
  if (result.retryAfterSec) {
    headers["Retry-After"] = String(result.retryAfterSec);
  }
  return NextResponse.json(
    { error: "Too many exports. Please wait and try again." },
    { status: 429, headers }
  );
}
