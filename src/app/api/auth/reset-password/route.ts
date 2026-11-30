import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { clearLoginFailLimit, invalidateUserClaims } from "@/lib/auth";
import { validatePasswordPolicy } from "@/lib/password-policy";
import {
  emailFromPasswordResetIdentifier,
  hashPasswordResetToken,
} from "@/lib/password-reset";
import {
  apiError,
  handleRouteError,
  validationError,
} from "@/lib/api-errors";

const resetSchema = z
  .object({
    token: z.string().min(1, "Reset token is required.").max(500),
    newPassword: z.string().min(1).max(100),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  });

export async function POST(request: Request) {
  try {
    // IP limit is enforced in middleware (same keys as RATE_LIMITS.resetPasswordIp).
    const body = await request.json().catch(() => null);
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return validationError(parsed.error);
    }

    const policy = validatePasswordPolicy(parsed.data.newPassword);
    if (!policy.ok) {
      return apiError(policy.message, 400);
    }

    const tokenHash = hashPasswordResetToken(parsed.data.token.trim());
    const record = await prisma.verificationToken.findFirst({
      where: { token: tokenHash },
    });

    if (!record || record.expires.getTime() <= Date.now()) {
      if (record) {
        await prisma.verificationToken
          .deleteMany({ where: { token: tokenHash } })
          .catch(() => undefined);
      }
      return apiError("This reset link is invalid or has expired.", 400);
    }

    const email = emailFromPasswordResetIdentifier(record.identifier);
    if (!email) {
      await prisma.verificationToken.deleteMany({ where: { token: tokenHash } });
      return apiError("This reset link is invalid or has expired.", 400);
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, password: true },
    });

    if (!user) {
      await prisma.verificationToken.deleteMany({
        where: { identifier: record.identifier },
      });
      return apiError("This reset link is invalid or has expired.", 400);
    }

    const next = parsed.data.newPassword.trim();
    if (user.password) {
      const same = await bcrypt.compare(next, user.password);
      if (same) {
        return apiError("Choose a password different from your current one.", 400);
      }
    }

    const hash = await bcrypt.hash(next, 12);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { password: hash, mustChangePassword: false },
      }),
      prisma.verificationToken.deleteMany({
        where: { identifier: record.identifier },
      }),
    ]);

    invalidateUserClaims(user.id);
    clearLoginFailLimit(user.email);

    return NextResponse.json({
      ok: true,
      message: "Password updated. You can sign in with your new password.",
    });
  } catch (err) {
    return handleRouteError(err, "Unable to reset password.");
  }
}
