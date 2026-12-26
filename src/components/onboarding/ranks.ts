import type { Rank } from "@/lib/onboarding";

/** Same order as RANKS in lib/onboarding.ts, which cannot be imported here: it brings the database client along. */
export const RANKS = ["trainee", "associate", "consultant", "partner"] as const satisfies readonly Rank[];
export type { Rank };
