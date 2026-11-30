"use client";

import Link from "next/link";
import { Calendar, ChevronRight } from "lucide-react";
import { CitationStatusBadge } from "@/components/citations/citation-status-badge";
import {
  citationDaysUntilDue,
  formatCitationExpiryLabel,
  formatCitationTitle,
  isCitationEditable,
  type SerializedCitationAssignment,
} from "@/lib/citations-shared";
import { cn } from "@/lib/utils";

interface CitationAssignmentCardProps {
  assignment: SerializedCitationAssignment;
  href?: string;
  /** Shows chevron + action hint (for expand-in-place lists). */
  interactive?: boolean;
  expanded?: boolean;
  actionHint?: string;
  showClub?: boolean;
  className?: string;
}

export function CitationAssignmentCard({
  assignment,
  href,
  interactive = false,
  expanded = false,
  actionHint,
  showClub = false,
  className,
}: CitationAssignmentCardProps) {
  const clickable = Boolean(href) || interactive;
  const incomplete = assignment.status === "EXPIRED";
  const canSubmit = isCitationEditable(assignment.status, assignment.dueDate);
  const hint =
    actionHint ??
    (interactive
      ? expanded
        ? "Close"
        : incomplete
          ? "View details"
          : canSubmit
            ? "Open to submit"
            : "View details"
      : undefined);

  const content = (
    <div
      className={cn(
        "depth-card-interactive flex items-start justify-between gap-3 rounded-xl border border-border/40 p-4",
        clickable && "group cursor-pointer",
        expanded && "border-accent/40 bg-accent/5",
        incomplete && "opacity-75",
        className
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p
            className={cn(
              "font-semibold group-hover:text-accent",
              incomplete ? "text-muted-foreground" : "text-foreground"
            )}
          >
            {formatCitationTitle(assignment.definition.title)}
          </p>
          <CitationStatusBadge status={assignment.status} />
        </div>
        {showClub && (
          <p className="text-sm text-muted-foreground">{assignment.club.name}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {assignment.periodLabel} · {assignment.definition.points} pts possible
          {assignment.awardedPoints > 0 && (
            <span className="ml-1 font-medium text-accent">
              · {assignment.awardedPoints} awarded
            </span>
          )}
        </p>
        {assignment.dueDate && (() => {
          const days = citationDaysUntilDue(assignment.dueDate);
          const urgent = days !== null && days <= 7;
          const label =
            formatCitationExpiryLabel(assignment.dueDate, assignment.status) ??
            `Last submission date · ${new Date(assignment.dueDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`;
          return (
            <p
              className={cn(
                "flex items-center gap-1 text-xs font-medium",
                incomplete || (days !== null && days <= 0)
                  ? "text-destructive"
                  : urgent
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-muted-foreground"
              )}
            >
              <Calendar className="h-3 w-3 shrink-0" />
              {label}
            </p>
          );
        })()}
        {assignment.reviewerComment && assignment.status === "REJECTED" && (
          <p className="text-xs text-destructive">Feedback: {assignment.reviewerComment}</p>
        )}
      </div>
      {clickable && (
        <div className="mt-0.5 flex shrink-0 flex-col items-end gap-1">
          {hint && (
            <span
              className={cn(
                "text-[11px] font-medium group-hover:underline",
                incomplete ? "text-muted-foreground" : "text-accent"
              )}
            >
              {hint}
            </span>
          )}
          <ChevronRight
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform group-hover:text-accent",
              expanded && "rotate-90"
            )}
          />
        </div>
      )}
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }
  return content;
}
