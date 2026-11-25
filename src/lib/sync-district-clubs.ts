import type { ClubStatus, PrismaClient } from "@/generated/prisma/client";
import { DISTRICT_COUNCIL_CLUB } from "@/lib/council-roster-data";
import { purgeLegacyDemoEvents } from "@/lib/legacy-demo-events";
import { DEMO_CLUB_CHARTER_ID } from "@/lib/demo-club";
import {
  DISTRICT_CLUBS,
  OFFICIAL_CLUB_CHARTER_IDS,
  clubDescription,
  parseCharterDate,
} from "@/lib/district-clubs-data";

const PRESERVED_CHARTER_IDS = new Set([
  ...OFFICIAL_CLUB_CHARTER_IDS,
  DISTRICT_COUNCIL_CLUB.riClubId,
  DEMO_CLUB_CHARTER_ID,
]);

export async function syncDistrictClubs(prisma: PrismaClient) {
  let created = 0;
  let updated = 0;
  let removed = 0;

  for (const club of DISTRICT_CLUBS) {
    const autoDescription = clubDescription(club) ?? null;
    const base = {
      name: club.name,
      charterNumber: club.riClubId,
      zone: club.zone,
      city: club.city ?? null,
      status: (club.status === "INACTIVE" ? "INACTIVE" : "ACTIVE") as ClubStatus,
      foundedAt: parseCharterDate(club.charterDate) ?? null,
    };

    const existing = await prisma.club.findUnique({
      where: { charterNumber: club.riClubId },
      select: { id: true, description: true },
    });

    if (existing) {
      // Never wipe a club-written About section. Only seed/refresh description
      // when it is empty or still exactly the auto "Sponsoring club: …" default.
      const current = existing.description?.trim() ?? "";
      const auto = autoDescription?.trim() ?? "";
      const shouldRefreshDescription = !current || current === auto;

      await prisma.club.update({
        where: { id: existing.id },
        data: {
          ...base,
          ...(shouldRefreshDescription ? { description: autoDescription } : {}),
        },
      });
      updated++;
    } else {
      await prisma.club.create({
        data: { ...base, description: autoDescription },
      });
      created++;
    }
  }

  const allClubs = await prisma.club.findMany({
    select: { id: true, charterNumber: true, name: true },
  });

  for (const club of allClubs) {
    if (club.charterNumber && PRESERVED_CHARTER_IDS.has(club.charterNumber)) {
      continue;
    }

    await prisma.user.deleteMany({
      where: {
        clubId: club.id,
        role: { in: ["CLUB_PRESIDENT", "CLUB_SECRETARY"] },
      },
    });

    await prisma.user.updateMany({
      where: { clubId: club.id },
      data: { clubId: null },
    });

    await prisma.club.delete({ where: { id: club.id } });
    removed++;
    console.log(`Removed non-official club: ${club.name} (${club.charterNumber ?? "no charter"})`);
  }

  const resetCouncilPoints = await prisma.member.updateMany({
    where: { club: { charterNumber: DISTRICT_COUNCIL_CLUB.riClubId } },
    data: { points: 0 },
  });

  const prunedMembers = await prisma.member.deleteMany({
    where: {
      club: {
        charterNumber: {
          notIn: [...OFFICIAL_CLUB_CHARTER_IDS, DISTRICT_COUNCIL_CLUB.riClubId],
        },
      },
    },
  });

  const purgedEvents = await purgeLegacyDemoEvents(prisma);

  return {
    total: DISTRICT_CLUBS.length,
    created,
    updated,
    removed,
    prunedMembers: prunedMembers.count,
    resetCouncilPoints: resetCouncilPoints.count,
    purgedEvents,
  };
}
