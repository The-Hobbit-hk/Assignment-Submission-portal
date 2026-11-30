"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ACTIVITY_TYPE_OPTIONS, type AdminActivityRow } from "@/lib/admin-activity";
import { useAdminActivity } from "@/hooks/use-admin-activity";
import { formatIstDateTime } from "@/lib/timezone";

function TypeBadge({ type }: { type: string }) {
  const failed = type === "LOGIN_FAILED";
  const success =
    type === "LOGIN" ||
    type.endsWith("_SUBMITTED") ||
    type === "PASSWORD_CHANGED" ||
    type === "PASSWORD_RESET";
  return (
    <Badge variant={failed ? "destructive" : success ? "success" : "outline"}>
      {type.replaceAll("_", " ")}
    </Badge>
  );
}

function MetadataCell({ row }: { row: AdminActivityRow }) {
  const [open, setOpen] = useState(false);
  if (row.metadata == null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div>
      <button
        type="button"
        className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        {open ? "Hide" : "Details"}
      </button>
      {open && (
        <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-muted/60 p-2 text-[11px] leading-relaxed text-foreground">
          {JSON.stringify(row.metadata, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function ActivityLogView() {
  const [type, setType] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [email, setEmail] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const filters = useMemo(
    () => ({ type, email, from, to, page, limit: 50 }),
    [type, email, from, to, page]
  );

  const { data, isLoading, isError } = useAdminActivity(filters);

  function applyEmailSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setEmail(emailInput.trim());
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Activity Log"
        subtitle="Track logins, password changes, and major ERP submissions (IST)."
      />

      <form
        onSubmit={applyEmailSearch}
        className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <label className="grid min-w-[10rem] gap-1 text-xs font-medium text-muted-foreground">
          Type
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={type}
            onChange={(e) => {
              setPage(1);
              setType(e.target.value);
            }}
          >
            {ACTIVITY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-medium text-muted-foreground">
          Email
          <div className="flex gap-2">
            <Input
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Search by email"
              className="h-9"
            />
            <Button type="submit" size="sm" className="h-9 shrink-0">
              <Search className="mr-1.5 h-3.5 w-3.5" />
              Search
            </Button>
          </div>
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          From (IST)
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            className="h-9"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          To (IST)
          <Input
            type="date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            className="h-9"
          />
        </label>
      </form>

      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : isError ? (
          <p className="p-6 text-center text-sm text-destructive">
            Could not load activity. Try again.
          </p>
        ) : !data?.data.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No activity matches these filters.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[11rem]">Time (IST)</TableHead>
                <TableHead className="w-[10rem]">Type</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Club</TableHead>
                <TableHead className="w-[7rem]">Meta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatIstDateTime(new Date(row.createdAt))}
                  </TableCell>
                  <TableCell>
                    <TypeBadge type={row.type} />
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium text-foreground">{row.title}</div>
                    {row.description && (
                      <div className="text-xs text-muted-foreground">{row.description}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.userEmail ? (
                      <>
                        <div>{row.userName ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">{row.userEmail}</div>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {row.clubName ?? "—"}
                  </TableCell>
                  <TableCell>
                    <MetadataCell row={row} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {data && data.pagination.totalPages > 1 && (
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
