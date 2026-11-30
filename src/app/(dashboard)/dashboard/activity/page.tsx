import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DISTRICT_ROLES } from "@/lib/roles";
import { ActivityLogView } from "@/components/admin/activity-log-view";
import type { UserRole } from "@/types/auth";

export const metadata = { title: "Activity Log" };

export default async function ActivityLogPage() {
  const session = await auth();
  if (!session?.user || !DISTRICT_ROLES.includes(session.user.role as UserRole)) {
    redirect("/dashboard");
  }

  return <ActivityLogView />;
}
