import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { getOrCreateCycle, serializeReport } from "@/lib/bluebook-cycle";
import { isCycleOpen } from "@/lib/bluebook-labels";
import { submitCouncilReportSchema } from "@/lib/validators/bluebook-cycle";
import { COUNCIL_BLUEBOOK_PARTICIPANT_ROLES, DISTRICT_ROLES } from "@/lib/roles";
import { isSubmissionWindowsBypassEnabled } from "@/lib/submission-windows";
import { logActivitySafe } from "@/lib/activity";
import { apiError, forbidden } from "@/lib/api-errors";

export async function POST(request: Request) {
  const { session, error } = await requireRole([
    ...COUNCIL_BLUEBOOK_PARTICIPANT_ROLES,
    ...DISTRICT_ROLES,
  ]);
  if (error) return error;

  try {
    const body = submitCouncilReportSchema.parse(await request.json());
    const cycle = await getOrCreateCycle(prisma, body.month, body.year);

    if (
      !isSubmissionWindowsBypassEnabled() &&
      (!cycle.isActive || !isCycleOpen(cycle.closesAt, cycle.opensAt))
    ) {
      return forbidden(
        "Submission window is closed. Blue Book submissions are only accepted until the last day of the month."
      );
    }

    const assignments = await prisma.councilBluebookAssignment.findMany({
      where: {
        assigneeId: session!.user.id,
        task: { month: body.month, year: body.year },
        status: "DRAFT",
      },
    });

    if (assignments.length === 0) {
      const anyAssigned = await prisma.councilBluebookAssignment.count({
        where: {
          assigneeId: session!.user.id,
          task: { month: body.month, year: body.year },
        },
      });
      if (anyAssigned === 0) {
        return apiError("No tasks assigned for this period.", 400);
      }
    }

    const existing = await prisma.councilBluebookReport.findUnique({
      where: { cycleId_assigneeId: { cycleId: cycle.id, assigneeId: session!.user.id } },
    });

    if (existing && existing.status !== "DRAFT") {
      return forbidden("Blue Book already submitted for this period.");
    }

    const proofUrls = (existing?.proofUrls as string[] | null) ?? [];
    if (proofUrls.length === 0) {
      return apiError("Upload at least one supporting document (PDF) before submitting.", 400);
    }

    const now = new Date();

    const reportId = await prisma.$transaction(async (tx) => {
      const report = await tx.councilBluebookReport.upsert({
        where: { cycleId_assigneeId: { cycleId: cycle.id, assigneeId: session!.user.id } },
        create: {
          cycleId: cycle.id,
          assigneeId: session!.user.id,
          submissionNotes: body.submissionNotes ?? null,
          proofUrls,
          status: "SUBMITTED",
          submittedAt: now,
        },
        update: {
          submissionNotes: body.submissionNotes ?? null,
          status: "SUBMITTED",
          submittedAt: now,
        },
        select: { id: true },
      });
      await tx.councilBluebookAssignment.updateMany({
        where: {
          assigneeId: session!.user.id,
          task: { month: body.month, year: body.year },
          status: "DRAFT",
        },
        data: { status: "SUBMITTED", submittedAt: now },
      });
      return report.id;
    });

    const report = await prisma.councilBluebookReport.findUniqueOrThrow({
      where: { id: reportId },
      include: { cycle: true, assignee: { select: { id: true, name: true, email: true } } },
    });

    await logActivitySafe({
      type: "BLUEBOOK_SUBMITTED",
      title: `Blue Book submitted: ${body.month}/${body.year}`,
      description: session!.user.email ?? session!.user.id,
      userId: session!.user.id,
      clubId: session!.user.clubId ?? undefined,
      metadata: {
        email: session!.user.email ?? null,
        entityId: report.id,
        month: body.month,
        year: body.year,
        path: "/api/bluebook/reports/submit",
      },
    });

    return NextResponse.json(serializeReport(report));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Submission failed.";
    return apiError(message, 400);
  }
}
