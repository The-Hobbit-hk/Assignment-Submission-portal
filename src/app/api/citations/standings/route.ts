import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import {
  getApprovedCitationPeriods,
  getClubCitationStandings,
  resolvePeriodLabel,
  validatePeriodForCadence,
} from "@/lib/citations";
import { siteConfig } from "@/config/site";
import { citationStandingsQuerySchema } from "@/lib/validators/citations";
import { forbidden, validationError, handleRouteError } from "@/lib/api-errors";
import { canViewCitationStandings } from "@/lib/roles";
import type { CitationCadence } from "@/generated/prisma/client";

export async function GET(request: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  if (!canViewCitationStandings(session!.user.role)) return forbidden();

  const { searchParams } = new URL(request.url);
  const parsed = citationStandingsQuerySchema.safeParse(
    Object.fromEntries(searchParams)
  );
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  try {
    const now = new Date();
    const cadence: CitationCadence = parsed.data.cadence ?? "MONTHLY";
    const year = parsed.data.year ?? now.getFullYear();
    const month = parsed.data.month ?? now.getMonth() + 1;
    const quarter = parsed.data.quarter ?? Math.ceil(month / 3);
    const rotaryYearLabel = parsed.data.rotaryYearLabel ?? siteConfig.rotaryYear;

    const period = validatePeriodForCadence(cadence, {
      year,
      month,
      quarter,
      rotaryYearLabel,
    });

    const [standings, approvedPeriods] = await Promise.all([
      getClubCitationStandings({
        cadence,
        year,
        month: cadence === "MONTHLY" ? month : undefined,
        quarter: cadence === "QUARTERLY" ? quarter : undefined,
        rotaryYearLabel: cadence === "YEARLY" ? rotaryYearLabel : undefined,
        limit: parsed.data.limit,
      }),
      getApprovedCitationPeriods(),
    ]);

    return NextResponse.json(
      {
        cadence,
        periodKey: period.periodKey,
        periodLabel: resolvePeriodLabel(cadence, {
          year: period.year,
          month: period.month ?? undefined,
          quarter: period.quarter ?? undefined,
          rotaryYearLabel: period.rotaryYearLabel ?? undefined,
        }),
        standings,
        approvedPeriods,
      },
      {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=240",
        },
      }
    );
  } catch (err) {
    return handleRouteError(err, "Failed to fetch citation standings.");
  }
}
