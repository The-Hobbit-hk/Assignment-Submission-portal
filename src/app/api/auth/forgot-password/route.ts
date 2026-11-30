import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";
import { sendPasswordResetEmail } from "@/lib/mailer";
import {
  buildPasswordResetUrl,
  createPasswordResetRawToken,
  hashPasswordResetToken,
  passwordResetExpiresAt,
  passwordResetIdentifier,
  PASSWORD_RESET_TTL_MS,
} from "@/lib/password-reset";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { handleRouteError, validationError } from "@/lib/api-errors";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(200),
});

const GENERIC_OK = {
  ok: true as const,
  message:
    "If an account exists for that email, we sent password reset instructions.",
};

export async function POST(request: Request) {
  try {
    // IP limit is enforced in middleware; email limit stays here (needs body).
    const body = await request.json().catch(() => null);
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const email = parsed.data.email.trim().toLowerCase();
    const emailLimit = rateLimit(
      `forgot-password-email:${email}`,
      RATE_LIMITS.forgotPasswordEmail.limit,
      RATE_LIMITS.forgotPasswordEmail.windowMs
    );
    if (!emailLimit.success) {
      // Same generic body as success — avoid leaking whether the email exists.
      return NextResponse.json(GENERIC_OK);
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, password: true, name: true },
    });

    // No user or passwordless account: still return generic success (no enumeration).
    if (!user?.password) {
      return NextResponse.json(GENERIC_OK);
    }

    const identifier = passwordResetIdentifier(email);
    const rawToken = createPasswordResetRawToken();
    const tokenHash = hashPasswordResetToken(rawToken);
    const expires = passwordResetExpiresAt();

    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({
        data: { identifier, token: tokenHash, expires },
      }),
    ]);

    const resetUrl = buildPasswordResetUrl(siteConfig.url, rawToken);
    const sent = await sendPasswordResetEmail({
      to: email,
      resetUrl,
      expiresMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60_000),
    });

    if (!sent.ok) {
      // Token is already stored; user can retry. Do not reveal delivery failure detail.
      console.error("[forgot-password] mail send failed for", email, sent.error);
    }

    return NextResponse.json(GENERIC_OK);
  } catch (err) {
    return handleRouteError(err, "Unable to process password reset request.");
  }
}
