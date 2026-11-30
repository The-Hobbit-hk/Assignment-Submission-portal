"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { AdminActivityRow } from "@/lib/admin-activity";
import type { PaginatedResult } from "@/lib/pagination";

export type AdminActivityFilters = {
  type?: string;
  email?: string;
  userId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
};

export function useAdminActivity(filters: AdminActivityFilters) {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  if (filters.email) params.set("email", filters.email);
  if (filters.userId) params.set("userId", filters.userId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));

  return useQuery({
    queryKey: ["admin", "activity", filters],
    queryFn: () =>
      apiJson<PaginatedResult<AdminActivityRow>>(`/api/admin/activity?${params}`),
    placeholderData: (prev) => prev,
  });
}
