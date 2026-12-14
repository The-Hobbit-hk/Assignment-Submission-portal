import { revalidatePath, revalidateTag } from "next/cache";

export function revalidatePublicEvents() {
  revalidateTag("public-events");
  revalidatePath("/calendar");
  revalidatePath("/events");
}

export function revalidatePublicClubs() {
  revalidateTag("public-clubs");
  revalidatePath("/clubs");
}

/** Invalidate district command-center SSR cache (120s TTL). */
export function revalidateCommandCenter() {
  revalidateTag("command-center");
}

/** Invalidate public club live-scores cache (10m TTL). */
export function revalidateClubScores() {
  revalidateTag("club-scores");
  revalidatePath("/clubs/scores");
}
