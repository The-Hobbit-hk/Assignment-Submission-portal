"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Award, CalendarClock, Loader2, Send } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { CitationAssignmentCard } from "@/components/citations/citation-assignment-card";
import { CitationStatusBadge } from "@/components/citations/citation-status-badge";
import { ReportingFileUpload } from "@/components/reporting/reporting-file-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useCitationAssignments,
  useUpdateCitationAssignment,
  uploadCitationProof,
  patchCitationAssignmentCaches,
} from "@/hooks/use-citations";
import {
  citationDaysUntilDue,
  citationTitleSortKey,
  formatCitationExpiryLabel,
  formatCitationTitle,
  getCitationsNeedingDeadlineAttention,
  isCitationEditable,
  type SerializedCitationAssignment,
} from "@/lib/citations-shared";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";

function toDateInputValue(iso: string | null | undefined) {
  if (!iso) return "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (match) return match[1];
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function fromDateInputValue(date: string) {
  if (!date) return null;
  return `${date}T12:00:00+05:30`;
}

function CitationSubmitPanel({ assignment }: { assignment: SerializedCitationAssignment }) {
  const qc = useQueryClient();
  const update = useUpdateCitationAssignment(assignment.id);
  const [notes, setNotes] = useState(assignment.clubNotes ?? "");
  const [proofUrl, setProofUrl] = useState<string | null>(assignment.proofUrl);
  const [completedDate, setCompletedDate] = useState(toDateInputValue(assignment.completedAt));

  // Keep local proof in sync if the list cache is updated (e.g. after upload) without wiping notes.
  useEffect(() => {
    if (assignment.proofUrl) setProofUrl(assignment.proofUrl);
  }, [assignment.proofUrl]);

  const editable = isCitationEditable(assignment.status, assignment.dueDate);
  const incomplete = assignment.status === "EXPIRED";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const expiryLabel = formatCitationExpiryLabel(assignment.dueDate, assignment.status);
  const daysLeft = citationDaysUntilDue(assignment.dueDate);

  const payload = () => ({
    clubNotes: notes,
    completedAt: fromDateInputValue(completedDate),
  });

  const saveDraft = () => {
    update.mutate(
      { ...payload(), saveDraft: true },
      { onSuccess: () => toast.success("Draft saved") }
    );
  };

  const submit = () => {
    if (!completedDate) {
      toast.error("Select the date of completion");
      return;
    }
    update.mutate(
      { ...payload(), submit: true },
      { onSuccess: () => toast.success("Submitted for DRR review") }
    );
  };

  return (
    <div className="depth-card mt-2 space-y-4 rounded-xl border border-border/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {formatCitationTitle(assignment.definition.title)}
        </p>
        <CitationStatusBadge status={assignment.status} />
      </div>
      <p className="text-xs text-muted-foreground">
        {assignment.periodLabel} · {assignment.definition.points} pts ·{" "}
        {assignment.definition.description ?? "Complete and upload proof."}
      </p>

      {expiryLabel && (
        <p
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium",
            incomplete || (daysLeft !== null && daysLeft <= 0)
              ? "bg-destructive/10 text-destructive"
              : daysLeft !== null && daysLeft <= 7
                ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-50"
                : "bg-muted/60 text-muted-foreground"
          )}
        >
          <CalendarClock className="h-4 w-4 shrink-0" />
          {expiryLabel}
        </p>
      )}

      {assignment.status === "REJECTED" && assignment.reviewerComment && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          DRR feedback: {assignment.reviewerComment}
        </p>
      )}

      {assignment.status === "APPROVED" ? (
        <p className="text-sm text-green-600">
          Approved — {assignment.awardedPoints} points awarded.
        </p>
      ) : assignment.status === "SUBMITTED" ? (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Awaiting DRR review.</p>
          {assignment.completedAt && (
            <p>
              Completed on{" "}
              {new Date(assignment.completedAt).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </p>
          )}
        </div>
      ) : incomplete ? (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          Deadline passed — marked Incomplete. Submission is disabled.
        </p>
      ) : editable ? (
        <>
          <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
            <li>Upload a proof document (required).</li>
            <li>Select the date of completion (required).</li>
            <li>Add optional notes, then click Submit for review.</li>
          </ol>
          <ReportingFileUpload
            label="1. Proof document"
            fileUrl={proofUrl}
            onUpload={async (file) => {
              const updated = await uploadCitationProof(assignment.id, file);
              setProofUrl(updated.proofUrl);
              patchCitationAssignmentCaches(qc, {
                ...assignment,
                ...updated,
                clubNotes: notes || updated.clubNotes,
                completedAt: fromDateInputValue(completedDate) ?? updated.completedAt,
              });
            }}
            onClear={() => setProofUrl(null)}
          />
          <div className="space-y-1.5">
            <Label
              htmlFor={`completed-${assignment.id}`}
              className="text-xs font-medium text-muted-foreground"
            >
              2. Date of completion
            </Label>
            <Input
              id={`completed-${assignment.id}`}
              type="date"
              value={completedDate}
              max={today}
              onChange={(e) => setCompletedDate(e.target.value)}
              className="max-w-xs border-border/60 bg-transparent"
            />
          </div>
          <Textarea
            placeholder="3. Club notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={saveDraft} disabled={update.isPending}>
              {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save draft
            </Button>
            <Button
              size="sm"
              onClick={submit}
              disabled={update.isPending || !proofUrl || !completedDate}
            >
              <Send className="h-4 w-4" />
              4. Submit for review
            </Button>
          </div>
          {(!proofUrl || !completedDate) && (
            <p className="text-xs text-muted-foreground">
              Submit stays disabled until proof is uploaded and a completion date is selected.
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}

export function CitationsMyContent() {
  const { data: assignments, isLoading } = useCitationAssignments();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const active = (assignments ?? []).slice().sort((a, b) => {
    const incompleteA = a.status === "EXPIRED" ? 1 : 0;
    const incompleteB = b.status === "EXPIRED" ? 1 : 0;
    if (incompleteA !== incompleteB) return incompleteA - incompleteB;
    const dueA = a.dueDate ? new Date(a.dueDate).getTime() : Number.POSITIVE_INFINITY;
    const dueB = b.dueDate ? new Date(b.dueDate).getTime() : Number.POSITIVE_INFINITY;
    if (dueA !== dueB) return dueA - dueB;
    return citationTitleSortKey(a.definition.title) - citationTitleSortKey(b.definition.title);
  });

  const deadlineAttention = getCitationsNeedingDeadlineAttention(active, 7);

  return (
    <div className="space-y-6">
      <section className="reporting-hero relative overflow-hidden rounded-2xl p-5 sm:p-6">
        <div className="flex gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent shadow-sm">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">
              Club portal
            </p>
            <h1 className="font-display text-xl font-bold sm:text-2xl">My Citations</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Tap a citation to open it, upload proof, then submit for DRR approval.
              Each card shows the last submission / expiry date.
            </p>
          </div>
        </div>
      </section>

      {!isLoading && deadlineAttention.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-amber-700/50 bg-amber-100 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-950 dark:text-amber-50">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" />
          <div>
            <p className="font-semibold text-amber-950 dark:text-amber-50">
              {deadlineAttention.length} citation
              {deadlineAttention.length === 1 ? "" : "s"} expiring soon
            </p>
            <p className="mt-0.5 text-xs text-amber-900/90 dark:text-amber-100/90">
              Check the expiry line on each citation below and submit before the last date.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : active.length === 0 ? (
        <div className="depth-card rounded-xl p-10 text-center text-muted-foreground">
          No citations assigned to your club yet.
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground sm:text-sm">
            {active.length} assigned · Select any row below to upload proof and submit.
          </p>
          {active.map((assignment) => {
            const isOpen = expandedId === assignment.id;
            return (
              <div key={assignment.id}>
                <button
                  type="button"
                  className="w-full text-left"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : assignment.id)}
                >
                  <CitationAssignmentCard
                    assignment={assignment}
                    interactive
                    expanded={isOpen}
                  />
                </button>
                {isOpen && <CitationSubmitPanel assignment={assignment} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
