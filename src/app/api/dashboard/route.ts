import { requireAuth } from "@/lib/api-auth";
import { jsonCached } from "@/lib/api-response";
import { getDashboardData } from "@/lib/dashboard";
import { handleRouteError } from "@/lib/api-errors";
import type { UserRole } from "@/types/auth";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const data = await getDashboardData({
      role: session!.user.role as UserRole,
      clubId: session!.user.clubId ?? null,
      userId: session!.user.id,
    });
    return jsonCached(data, { maxAge: 60 });
  } catch (err) {
    return handleRouteError(err, "Failed to fetch dashboard data.");
  }
}
