import { unstable_cache } from "next/cache";
import { COUNCIL_MEMBER_FILTER } from "@/lib/council-roster-data";
import { getPublicCalendarEvents } from "@/lib/public-site-data";
import { prisma } from "@/lib/prisma";
import { DISTRICT_ROLES } from "@/lib/roles";
import type { DashboardData, ActivityItem } from "@/types/dashboard";
import type { UserRole } from "@/types/auth";
import type { Prisma } from "@/generated/prisma/client";

async function fetchDashboardOverview(): Promise<
  Pick<DashboardData, "calendarEvents" | "leaderboard">
> {
  const [publicEvents, leaderboardMembers] = await Promise.all([
    // Same source as the public /calendar page (DB + Google Calendar sync).
    getPublicCalendarEvents(),
    prisma.member.findMany({
      where: COUNCIL_MEMBER_FILTER,
      orderBy: [{ points: "desc" }, { firstName: "asc" }],
      take: 3,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        points: true,
        avatar: true,
        homeClub: true,
        club: { select: { name: true } },
      },
    }),
  ]);

  return {
    calendarEvents: publicEvents.map((e) => ({
      id: e.id,
      title: e.title,
      date: e.startDate.toISOString(),
      type: e.type,
    })),
    leaderboard: leaderboardMembers.map((m, i) => ({
      rank: i + 1,
      memberId: m.id,
      name: `${m.firstName} ${m.lastName}`,
      clubName: m.homeClub?.trim() || m.club.name,
      points: m.points,
      avatar: m.avatar,
    })),
  };
}

const getCachedDashboardOverview = unstable_cache(
  fetchDashboardOverview,
  ["dashboard-overview", "council-top-performers-v1"],
  { revalidate: 120, tags: ["public-events"] }
);

async function fetchRecentActivity(input: {
  role: UserRole;
  clubId: string | null;
  userId: string;
}): Promise<ActivityItem[]> {
  const where: Prisma.ActivityWhereInput = {};

  if (DISTRICT_ROLES.includes(input.role)) {
    // District admins see global feed (exclude noisy failed-login spam from home widget).
    where.type = { not: "LOGIN_FAILED" };
  } else if (input.clubId) {
    where.OR = [{ clubId: input.clubId }, { userId: input.userId }];
    where.type = {
      notIn: ["LOGIN_FAILED", "LOGIN", "PASSWORD_CHANGED", "PASSWORD_RESET"],
    };
  } else {
    where.userId = input.userId;
    where.type = {
      notIn: ["LOGIN_FAILED", "LOGIN", "PASSWORD_CHANGED", "PASSWORD_RESET"],
    };
  }

  const rows = await prisma.activity.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      type: true,
      title: true,
      description: true,
      createdAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function getDashboardData(scope?: {
  role: UserRole;
  clubId: string | null;
  userId: string;
}): Promise<DashboardData> {
  const overview = await getCachedDashboardOverview();
  const recentActivity = scope
    ? await fetchRecentActivity(scope)
    : [];

  return {
    ...overview,
    kpis: [],
    statistics: [],
    upcomingEvents: [],
    recentActivity,
  };
}
