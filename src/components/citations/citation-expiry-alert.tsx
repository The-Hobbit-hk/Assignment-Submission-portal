"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { AlertTriangle, CalendarClock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCitationAssignments } from "@/hooks/use-citations";
import {
  citationDaysUntilDue,
  formatCitationDueDate,
  formatCitationTitle,
  getCitationsNeedingDeadlineAttention,
} from "@/lib/citations-shared";
import { canSubmitCitations } from "@/lib/roles";
import { cn } from "@/lib/utils";

const DISMISS_PREFIX = "citation-expiry-dismissed:";

function todayIstKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function dismissStorageKey(userId: string) {
  return `${DISMISS_PREFIX}${userId}:${todayIstKey()}`;
}

function urgencyClass(days: number | null) {
  if (days === null) return "text-muted-foreground";
  if (days <= 0) return "text-destructive";
  if (days <= 2) return "text-amber-700 dark:text-amber-400";
  return "text-foreground";
}

/**
 * Club-facing modal when any open DRR citation is due within 7 days or already past
 * the last submission date. Dismissible once per IST calendar day.
 */
export function CitationExpiryAlert() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;
  const userId = session?.user?.id;
  const mustChangePassword = Boolean(session?.user?.mustChangePassword);
  const eligible =
    status === "authenticated" &&
    Boolean(role && canSubmitCitations(role)) &&
    !mustChangePassword;

  const { data: assignments, isLoading } = useCitationAssignments({
    enabled: eligible,
  });

  const urgent = useMemo(
    () => (eligible ? getCitationsNeedingDeadlineAttention(assignments ?? [], 7) : []),
    [eligible, assignments]
  );

  const [dismissed, setDismissed] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!eligible || !userId) {
      setDismissed(true);
      setReady(true);
      return;
    }
    try {
      setDismissed(localStorage.getItem(dismissStorageKey(userId)) === "1");
    } catch {
      setDismissed(false);
    }
    setReady(true);
  }, [eligible, userId]);

  const open = ready && eligible && !isLoading && urgent.length > 0 && !dismissed;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  function dismiss() {
    if (userId) {
      try {
        localStorage.setItem(dismissStorageKey(userId), "1");
      } catch {
        /* ignore quota / private mode */
      }
    }
    setDismissed(true);
  }

  if (!open) return null;

  const overdueCount = urgent.filter((a) => (citationDaysUntilDue(a.dueDate) ?? 0) < 0).length;
  const dueSoonCount = urgent.length - overdueCount;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-expiry-title"
    >
      <div className="depth-panel relative w-full max-w-lg rounded-2xl bg-background p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={dismiss}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-start gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 id="citation-expiry-title" className="text-lg font-semibold tracking-tight">
              Citation deadline alert
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {overdueCount > 0 && dueSoonCount > 0
                ? `${overdueCount} past last submission date, ${dueSoonCount} expiring soon.`
                : overdueCount > 0
                  ? `${overdueCount} citation${overdueCount === 1 ? "" : "s"} past the last submission date.`
                  : `${dueSoonCount} citation${dueSoonCount === 1 ? "" : "s"} approaching the last submission date.`}
            </p>
          </div>
        </div>

        <ul className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border/50 bg-muted/30 p-2">
          {urgent.map((a) => {
            const days = citationDaysUntilDue(a.dueDate);
            const dateLabel = a.dueDate ? formatCitationDueDate(a.dueDate) : "—";
            const when =
              days === null
                ? dateLabel
                : days < 0
                  ? `Passed · ${dateLabel}`
                  : days === 0
                    ? `Expires today · ${dateLabel}`
                    : days === 1
                      ? `Expires tomorrow · ${dateLabel}`
                      : `Expires in ${days} days · ${dateLabel}`;
            return (
              <li
                key={a.id}
                className="flex items-start gap-2 rounded-lg bg-background px-3 py-2 text-sm"
              >
                <CalendarClock
                  className={cn("mt-0.5 h-4 w-4 shrink-0", urgencyClass(days))}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">
                    {formatCitationTitle(a.definition.title)}
                  </p>
                  <p className={cn("text-xs", urgencyClass(days))}>{when}</p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild className="flex-1 sm:flex-none">
            <Link href="/dashboard/citations/my" onClick={dismiss}>
              Go to My Citations
            </Link>
          </Button>
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={dismiss}>
            Remind me later
          </Button>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          You can dismiss this once per day. Deadlines show on each citation in My Citations.
        </p>
      </div>
    </div>
  );
}
