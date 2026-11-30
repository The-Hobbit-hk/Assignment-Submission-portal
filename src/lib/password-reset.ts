import { createHash, randomBytes } from "node:crypto";

/** Prefix on VerificationToken.identifier so reset tokens never collide with other uses. */
export const PASSWORD_RESET_IDENTIFIER_PREFIX = "password-reset:";

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export function passwordResetIdentifier(email: string): string {
  return `${PASSWORD_RESET_IDENTIFIER_PREFIX}${email.trim().toLowerCase()}`;
}

export function emailFromPasswordResetIdentifier(identifier: string): string | null {
  if (!identifier.startsWith(PASSWORD_RESET_IDENTIFIER_PREFIX)) return null;
  const email = identifier.slice(PASSWORD_RESET_IDENTIFIER_PREFIX.length).trim().toLowerCase();
  return email || null;
}

/** Generate a URL-safe raw token (store only the hash). */
export function createPasswordResetRawToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashPasswordResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function passwordResetExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
}

export function buildPasswordResetUrl(appOrigin: string, rawToken: string): string {
  const base = appOrigin.replace(/\/$/, "");
  const url = new URL(`${base}/reset-password`);
  url.searchParams.set("token", rawToken);
  return url.toString();
}
