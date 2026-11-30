"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyCouncilTasks } from "@/hooks/use-council-assignments";
import { COUNCIL_BLUEBOOK_PARTICIPANT_ROLES } from "@/lib/roles";
import {
  formatIstDate,
  istCalendarParts,
  istDaysUntil,
  isIstDeadlineUrgent,
} from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth";

const EXPIRY_DISMISS_PREFIX = "bluebook-expiry-dismissed:";
const REVIEW_SEEN_PREFIX = "bluebook-review-seen:";

function todayIstKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function expiryDismissKey(userId: string) {
  return `${EXPIRY_DISMISS_PREFIX}${userId}:${todayIstKey()}`;
}

function reviewSeenKey(userId: string, reportId: string, reviewedAt: string) {
  return `${REVIEW_SEEN_PREFIX}${userId}:${reportId}:${reviewedAt}`;
}

function deadlineLabel(days: number | null, date: Date) {
  const dateLabel = formatIstDate(date, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (days === null) return dateLabel;
  if (days === 0) return `Closes today · ${dateLabel}`;
  if (days === 1) return `Closes tomorrow · ${dateLabel}`;
  return `Closes in ${days} days · ${dateLabel}`;
}

function urgencyClass(days: number | null) {
  if (days === null) return "text-muted-foreground";
  if (days <= 0) return "text-destructive";
  if (days <= 2) return "text-amber-900 dark:text-amber-200";
  return "text-foreground";
}

function isParticipant(role: UserRole | undefined) {
  return Boolean(role && COUNCIL_BLUEBOOK_PARTICIPANT_ROLES.includes(role));
}

/**
 * Council Blue Book alerts:
 * 1) Review result when District Secretary has marked the submission
 * 2) Deadline popup when the monthly cycle closes within 7 IST days (not past)
 *
 * Review takes priority over the deadline popup. Deadline dismisses once per IST day;
 * review dismisses per reviewedAt so re-evaluation can notify again.
 */
export function BluebookCouncilAlerts() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;
  const userId = session?.user?.id;
  const mustChangePassword = Boolean(session?.user?.mustChangePassword);
  const eligible =
    status === "authenticated" && isParticipant(role) && !mustChangePassword;

  const { month, year } = istCalendarParts();
  const { data, isLoading } = useMyCouncilTasks(month, year, { enabled: eligible });

  const [expiryDismissed, setExpiryDismissed] = useState(true);
  const [reviewDismissed, setReviewDismissed] = useState(true);
  const [ready, setReady] = useState(false);

  const reviewToken = useMemo(() => {
    if (!data?.stats.reviewDone || !data.report?.id) return null;
    const reviewedAt =
      data.report.reviewedAt ??
      data.assignments
        .map((a) => a.reviewedAt)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ??
      null;
    if (!reviewedAt) return null;
    return { reportId: data.report.id, reviewedAt };
  }, [data]);

  const reviewStorageId = reviewToken
    ? `${reviewToken.reportId}:${reviewToken.reviewedAt}`
    : null;

  const cycleUrgent = useMemo(() => {
    if (!data?.cycle?.closesAt || !data.assignments.length) return false;
    const canStillSubmit = data.report == null || data.report.status === "DRAFT";
    if (!canStillSubmit) return false;
    const windowOpen =
      data.stats.windowState === "open" || Boolean(data.stats.testingMode);
    if (!windowOpen) return false;
    return isIstDeadlineUrgent(data.cycle.closesAt, 7);
  }, [data]);

  const unfinishedTasks = useMemo(() => {
    if (!data) return [];
    return data.assignments.filter(
      (a) => a.status === "DRAFT" || a.status === "EXPIRED"
    );
  }, [data]);

  useEffect(() => {
    if (!eligible || !userId) {
      setExpiryDismissed(true);
      setReviewDismissed(true);
      setReady(true);
      return;
    }
    try {
      setExpiryDismissed(localStorage.getItem(expiryDismissKey(userId)) === "1");
      if (reviewToken) {
        setReviewDismissed(
          localStorage.getItem(
            reviewSeenKey(userId, reviewToken.reportId, reviewToken.reviewedAt)
          ) === "1"
        );
      } else {
        setReviewDismissed(true);
      }
    } catch {
      setExpiryDismissed(false);
      setReviewDismissed(Boolean(reviewStorageId) ? false : true);
    }
    setReady(true);
  }, [eligible, userId, reviewStorageId, reviewToken]);

  const showReview =
    ready && eligible && !isLoading && Boolean(reviewToken) && !reviewDismissed;
  const showExpiry =
    ready && eligible && !isLoading && cycleUrgent && !expiryDismissed && !showReview;

  useEffect(() => {
    if (!showReview && !showExpiry) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [showReview, showExpiry]);

  function dismissExpiry() {
    if (userId) {
      try {
        localStorage.setItem(expiryDismissKey(userId), "1");
      } catch {
        /* ignore */
      }
    }
    setExpiryDismissed(true);
  }

  function dismissReview() {
    if (userId && reviewToken) {
      try {
        localStorage.setItem(
          reviewSeenKey(userId, reviewToken.reportId, reviewToken.reviewedAt),
          "1"
        );
      } catch {
        /* ignore */
      }
    }
    setReviewDismissed(true);
  }

  if (showReview && data) {
    const completed = data.stats.tasksCompleted ?? 0;
    const incomplete = data.stats.tasksIncomplete ?? 0;
    const total = data.stats.totalTasks ?? data.assignments.length;
    const reviewed = data.assignments.filter(
      (a) => a.status === "APPROVED" || a.status === "REJECTED"
    );

    return (
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bluebook-review-title"
      >
        <div className="depth-panel relative w-full max-w-lg rounded-2xl bg-background p-5 shadow-2xl sm:p-6">
          <button
            type="button"
            onClick={dismissReview}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mb-4 flex items-start gap-3 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="bluebook-review-title" className="text-lg font-semibold tracking-tight">
                Blue Book reviewed
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Your {data.cycle.periodLabel} submission has been marked — {completed} completed
                {incomplete > 0 ? `, ${incomplete} incomplete` : ""} out of {total} tasks.
              </p>
            </div>
          </div>

          {data.report?.reviewerComment && (
            <p className="mb-3 rounded-lg border border-border/50 bg-muted/40 px-3 py-2 text-sm">
              <span className="font-medium">Secretary note: </span>
              {data.report.reviewerComment}
            </p>
          )}

          <ul className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border/50 bg-muted/30 p-2">
            {reviewed.map((a) => {
              const ok = a.status === "APPROVED";
              return (
                <li
                  key={a.id}
                  className="flex items-start gap-2 rounded-lg bg-background px-3 py-2 text-sm"
                >
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{a.task?.title ?? "Task"}</p>
                    <p
                      className={cn(
                        "text-xs",
                        ok ? "text-green-700 dark:text-green-400" : "text-destructive"
                      )}
                    >
                      {ok ? "Completed" : "Incomplete"}
                      {a.reviewerComment ? ` · ${a.reviewerComment}` : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild className="flex-1 sm:flex-none">
              <Link href="/dashboard/bluebook/my-tasks" onClick={dismissReview}>
                View My Bluebook
              </Link>
            </Button>
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={dismissReview}>
              Got it
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (showExpiry && data) {
    const closesAt = new Date(data.cycle.closesAt);
    const days = istDaysUntil(closesAt);

    return (
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bluebook-expiry-title"
      >
        <div className="depth-panel relative w-full max-w-lg rounded-2xl bg-background p-5 shadow-2xl sm:p-6">
          <button
            type="button"
            onClick={dismissExpiry}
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
              <h2 id="bluebook-expiry-title" className="text-lg font-semibold tracking-tight">
                Blue Book deadline alert
              </h2>
              <p className={cn("mt-1 text-sm font-medium", urgencyClass(days))}>
                {deadlineLabel(days, closesAt)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {unfinishedTasks.length > 0
                  ? `${unfinishedTasks.length} task${unfinishedTasks.length === 1 ? "" : "s"} still pending for ${data.cycle.periodLabel}. Submit before the window closes.`
                  : `Submit your ${data.cycle.periodLabel} Blue Book before the window closes.`}
              </p>
            </div>
          </div>

          {unfinishedTasks.length > 0 && (
            <ul className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border/50 bg-muted/30 p-2">
              {unfinishedTasks.map((a) => {
                const taskDays = istDaysUntil(a.task?.dueDate);
                const due = a.task?.dueDate ? new Date(a.task.dueDate) : null;
                return (
                  <li
                    key={a.id}
                    className="flex items-start gap-2 rounded-lg bg-background px-3 py-2 text-sm"
                  >
                    <CalendarClock
                      className={cn("mt-0.5 h-4 w-4 shrink-0", urgencyClass(taskDays))}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{a.task?.title ?? "Task"}</p>
                      {due && (
                        <p className={cn("text-xs", urgencyClass(taskDays))}>
                          {taskDays !== null && taskDays < 0
                            ? `Task due passed · ${formatIstDate(due, { day: "numeric", month: "short", year: "numeric" })}`
                            : deadlineLabel(taskDays, due).replace(/^Closes/, "Due")}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild className="flex-1 sm:flex-none">
              <Link href="/dashboard/bluebook/my-tasks" onClick={dismissExpiry}>
                Go to My Bluebook
              </Link>
            </Button>
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={dismissExpiry}>
              Remind me later
            </Button>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            You can dismiss this once per day. The submission window closes at end of month (IST).
          </p>
        </div>
      </div>
    );
  }

  return null;
}
