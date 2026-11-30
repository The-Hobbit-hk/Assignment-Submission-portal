import type { ActivityType, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { DISTRICT_ROLES } from "@/lib/roles";
import { ACTIVITY_TYPES, serializeAdminActivity } from "@/lib/admin-activity";
import { getPaginationParams, buildPaginatedResult } from "@/lib/pagination";
import { apiError, handleRouteError } from "@/lib/api-errors";
import { istWallTime } from "@/lib/timezone";

export const runtime = "nodejs";

function parseIstDayBound(value: string | null, endOfDay: boolean): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (endOfDay) return istWallTime(year, month, day, 23, 59, 59, 999);
  return istWallTime(year, month, day, 0, 0, 0, 0);
}

export async function GET(request: Request) {
  const { error } = await requireRole([...DISTRICT_ROLES]);
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = getPaginationParams(searchParams, 50);
    const type = searchParams.get("type")?.trim() ?? "";
    const userId = searchParams.get("userId")?.trim() ?? "";
    const email = searchParams.get("email")?.trim().toLowerCase() ?? "";
    const from = parseIstDayBound(searchParams.get("from"), false);
    const to = parseIstDayBound(searchParams.get("to"), true);

    if (searchParams.get("from") && !from) {
      return apiError("Invalid from date. Use YYYY-MM-DD.", 400);
    }
    if (searchParams.get("to") && !to) {
      return apiError("Invalid to date. Use YYYY-MM-DD.", 400);
    }
    if (type && !ACTIVITY_TYPES.includes(type as ActivityType)) {
      return apiError("Invalid activity type.", 400);
    }

    const where: Prisma.ActivityWhereInput = {};

    if (type) {
      where.type = type as ActivityType;
    }

    if (userId) {
      where.userId = userId;
    }

    if (email) {
      // Titles include email for login events; user relation covers authenticated actions.
      where.OR = [
        { user: { email: { contains: email, mode: "insensitive" } } },
        { title: { contains: email, mode: "insensitive" } },
        { description: { contains: email, mode: "insensitive" } },
      ];
    }

    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    }

    const [total, rows] = await Promise.all([
      prisma.activity.count({ where }),
      prisma.activity.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          user: { select: { name: true, email: true } },
          // Club relation is optional on schema (clubId without Club relation field name?)
        },
      }),
    ]);

    // Activity.clubId has no Club relation in schema — resolve names in a second query when needed.
    const clubIds = [
      ...new Set(rows.map((r) => r.clubId).filter((id): id is string => Boolean(id))),
    ];
    const clubs =
      clubIds.length > 0
        ? await prisma.club.findMany({
            where: { id: { in: clubIds } },
            select: { id: true, name: true },
          })
        : [];
    const clubNameById = new Map(clubs.map((c) => [c.id, c.name]));

    const data = rows.map((row) =>
      serializeAdminActivity({
        ...row,
        club: row.clubId
          ? { name: clubNameById.get(row.clubId) ?? "Unknown club" }
          : null,
      })
    );

    return Response.json(buildPaginatedResult(data, total, page, limit));
  } catch (err) {
    return handleRouteError(err, "Failed to load activity log.");
  }
}
