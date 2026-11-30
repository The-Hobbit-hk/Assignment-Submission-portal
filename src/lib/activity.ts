import type { ActivityType, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type LoginFailReason =
  | "wrong_password"
  | "unknown_user"
  | "rate_limited"
  | "validation";

export interface LogActivityInput {
  type: ActivityType;
  title: string;
  description?: string;
  metadata?: Prisma.InputJsonValue;
  memberId?: string;
  clubId?: string;
  userId?: string;
}

export async function logActivity(input: LogActivityInput) {
  return prisma.activity.create({ data: input });
}

/** Best-effort write — never throws into the caller’s main path. */
export async function logActivitySafe(input: LogActivityInput): Promise<void> {
  try {
    await logActivity(input);
  } catch (err) {
    console.error("[activity] failed to log", input.type, err);
  }
}

export async function logLoginSuccess(input: {
  userId: string;
  email: string;
  clubId?: string | null;
}): Promise<void> {
  await logActivitySafe({
    type: "LOGIN",
    title: `Signed in: ${input.email}`,
    description: "Successful credentials login",
    userId: input.userId,
    clubId: input.clubId ?? undefined,
    metadata: { email: input.email, path: "/api/auth/callback/credentials" },
  });
}

export async function logLoginFailed(input: {
  email: string;
  reason: LoginFailReason;
  userId?: string | null;
  clubId?: string | null;
}): Promise<void> {
  await logActivitySafe({
    type: "LOGIN_FAILED",
    title: `Failed login: ${input.email || "(empty)"}`,
    description: input.reason,
    userId: input.userId ?? undefined,
    clubId: input.clubId ?? undefined,
    metadata: {
      email: input.email || null,
      reason: input.reason,
      path: "/api/auth/callback/credentials",
    },
  });
}
