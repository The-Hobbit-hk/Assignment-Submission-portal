import type { ActivityType } from "@/generated/prisma/client";

export const ACTIVITY_TYPE_OPTIONS: { value: ActivityType | ""; label: string }[] = [
  { value: "", label: "All types" },
  { value: "LOGIN", label: "Login success" },
  { value: "LOGIN_FAILED", label: "Login failed" },
  { value: "PASSWORD_CHANGED", label: "Password changed" },
  { value: "PASSWORD_RESET", label: "Password reset" },
  { value: "BLUEBOOK_SUBMITTED", label: "Blue Book submitted" },
  { value: "REPORT_SUBMITTED", label: "Report submitted" },
  { value: "CITATION_SUBMITTED", label: "Citation submitted" },
  { value: "MEMBER_JOINED", label: "Member joined" },
  { value: "MEMBER_UPDATED", label: "Member updated" },
  { value: "EVENT_CREATED", label: "Event created" },
  { value: "CLUB_CREATED", label: "Club created" },
  { value: "DOCUMENT_UPLOADED", label: "Document uploaded" },
];

export const ACTIVITY_TYPES = ACTIVITY_TYPE_OPTIONS.map((o) => o.value).filter(
  Boolean
) as ActivityType[];

export type AdminActivityRow = {
  id: string;
  type: ActivityType;
  title: string;
  description: string | null;
  metadata: unknown;
  createdAt: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  clubId: string | null;
  clubName: string | null;
  memberId: string | null;
};

export function serializeAdminActivity(row: {
  id: string;
  type: ActivityType;
  title: string;
  description: string | null;
  metadata: unknown;
  createdAt: Date;
  userId: string | null;
  clubId: string | null;
  memberId: string | null;
  user: { name: string | null; email: string } | null;
  club?: { name: string } | null;
}): AdminActivityRow {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    metadata: row.metadata,
    createdAt: row.createdAt.toISOString(),
    userId: row.userId,
    userName: row.user?.name ?? null,
    userEmail: row.user?.email ?? null,
    clubId: row.clubId,
    clubName: row.club?.name ?? null,
    memberId: row.memberId,
  };
}
