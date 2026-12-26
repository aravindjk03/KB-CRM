import type { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { ADMIN_ROLES, MANAGER_ROLES, leadScope, type CurrentUser } from "./auth";
import { db } from "./db";
import { needsAcceptance } from "./legal";
import { getSecrets, secretStatus } from "./settings";

/**
 * Agent certification: the guided programme new users see after their first login.
 *
 * What a person has achieved is worked out here from real records (activities, tasks, team, settings).
 * The browser can only say "check my progress" and "I have seen this tour step"; it never sends points or
 * completed missions. These points are separate from User.points, which is the agents' leaderboard.
 */

/** Accounts older than this never see the welcome dialog; they can start from the account menu. Set before the first real sign-up, so everyone is offered the tour once. */
export const RELEASED_AT = new Date("2026-12-01T00:00:00Z");

export const TOUR_STEPS = ["dashboard", "nav", "leads", "record", "pipeline", "properties", "visits", "settings", "alerts", "account"] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

export const RANKS = ["trainee", "associate", "consultant", "partner"] as const;
export type Rank = (typeof RANKS)[number];
export type LevelId = "orientation" | "deal" | "agency";

type MissionDef = { id: string; level: LevelId; points: number; roles?: Role[]; href: string; target?: string };

/** `href` "lead" means the practice lead. `target` is the data-tour element pointed at after "Take me there". */
export const MISSIONS = [
  { id: "tour", level: "orientation", points: 100, href: "/app" },
  { id: "lead", level: "deal", points: 50, href: "/app/leads", target: "lead-new" },
  { id: "note", level: "deal", points: 50, href: "lead", target: "lead-log" },
  { id: "stage", level: "deal", points: 50, href: "/app/pipeline", target: "pipeline-board" },
  { id: "task", level: "deal", points: 50, href: "lead", target: "task-new" },
  { id: "visit", level: "deal", points: 100, href: "lead", target: "lead-visit" },
  { id: "deal", level: "deal", points: 100, href: "lead", target: "deal-new" },
  { id: "property", level: "agency", points: 100, roles: MANAGER_ROLES, href: "/app/properties", target: "property-new" },
  { id: "team", level: "agency", points: 100, roles: ADMIN_ROLES, href: "/app/settings?tab=team", target: "team-add" },
  { id: "channel", level: "agency", points: 125, roles: ADMIN_ROLES, href: "/app/settings?tab=integrations", target: "integrations" },
  { id: "assistant", level: "agency", points: 75, roles: ADMIN_ROLES, href: "/app/settings?tab=integrations", target: "integrations" },
  { id: "form", level: "agency", points: 100, roles: MANAGER_ROLES, href: "form" },
] as const satisfies readonly MissionDef[];
export type MissionId = (typeof MISSIONS)[number]["id"];

const LEVELS: LevelId[] = ["orientation", "deal", "agency"];

// ------------------------------------------------------------------ stored state (User.onboarding)

const when = z.string().datetime();
const stateSchema = z.object({
  startedAt: when.optional(),
  /** "Skip for now" on the welcome dialog */
  skippedAt: when.optional(),
  /** Tracker closed for good (until reopened from the account menu) */
  dismissedAt: when.optional(),
  tour: z.array(z.string().max(40)).max(50).default([]),
  /** mission id → when it was verified */
  done: z.record(z.string().max(40), when).default({}),
});
export type OnboardingState = z.infer<typeof stateSchema>;

/** Unreadable or old data is treated as "not started": the tutorial must never break a page. */
export function parseState(raw: unknown): OnboardingState {
  const r = stateSchema.safeParse(raw ?? {});
  return r.success ? r.data : { tour: [], done: {} };
}

export const onboardingAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }).strict(),
  z.object({ action: z.literal("skip") }).strict(),
  z.object({ action: z.literal("dismiss") }).strict(),
  z.object({ action: z.literal("tour"), step: z.enum(TOUR_STEPS) }).strict(),
  z.object({ action: z.literal("check") }).strict(),
]);
export type OnboardingAction = z.infer<typeof onboardingAction>;

/** Everything about the person that decides which missions they get. */
export type Viewer = {
  role: Role;
  createdAt: Date;
  slug: string;
  /** Still has to accept the current terms: nothing may be offered before that */
  gated: boolean;
  /** Supplied by the platform, so there is nothing for this agency to connect */
  provided: { channel: boolean; assistant: boolean };
  practiceLeadId?: string | null;
};

export function tourStepsFor(role: Role): TourStep[] {
  return TOUR_STEPS.filter((s) => s !== "settings" || ADMIN_ROLES.includes(role));
}

function missionsFor(v: Viewer) {
  return (MISSIONS as readonly (MissionDef & { id: MissionId })[]).filter((m) => {
    if (m.roles && !m.roles.includes(v.role)) return false;
    return !(m.id === "channel" && v.provided.channel) && !(m.id === "assistant" && v.provided.assistant);
  });
}

function hrefFor(m: MissionDef, v: Viewer) {
  if (m.href === "lead") return v.practiceLeadId ? `/app/leads/${v.practiceLeadId}` : "/app/leads";
  if (m.href === "form") return ADMIN_ROLES.includes(v.role) ? "/app/settings?tab=developers" : `/f/${v.slug}`;
  return m.href;
}

export type MissionView = { id: MissionId; points: number; href: string; target?: string; doneAt: string | null };
export type LevelView = { id: LevelId; missions: MissionView[]; points: number; total: number; complete: boolean };
export type Progress = {
  /** Offer the welcome dialog */
  welcome: boolean;
  started: boolean;
  dismissed: boolean;
  complete: boolean;
  completedAt: string | null;
  points: number;
  total: number;
  rank: Rank;
  /** Ranks this person can reach with their role, lowest first */
  ladder: Rank[];
  levels: LevelView[];
  tour: { steps: TourStep[]; seen: TourStep[] };
};
/** Reply to an action: what was verified just now. */
export type ProgressUpdate = Progress & { fresh: MissionId[]; levelUp: LevelId | null };

export function buildProgress(v: Viewer, s: OnboardingState): Progress {
  const mine = missionsFor(v);
  const levels = LEVELS.flatMap((id): LevelView[] => {
    const missions = mine.filter((m) => m.level === id).map((m) => ({ id: m.id, points: m.points, href: hrefFor(m, v), target: m.target, doneAt: s.done[m.id] ?? null }));
    if (!missions.length) return [];
    const done = missions.filter((m) => m.doneAt);
    return [{ id, missions, points: sum(done), total: sum(missions), complete: done.length === missions.length }];
  });
  const complete = levels.every((l) => l.complete);
  const steps = tourStepsFor(v.role);
  const started = Boolean(s.startedAt);
  return {
    welcome: !v.gated && v.createdAt >= RELEASED_AT && !started && !s.skippedAt && !s.dismissedAt,
    started,
    dismissed: Boolean(s.dismissedAt),
    complete,
    completedAt: complete ? levels.flatMap((l) => l.missions.map((m) => m.doneAt!)).sort().at(-1)! : null,
    points: levels.reduce((a, l) => a + l.points, 0),
    total: levels.reduce((a, l) => a + l.total, 0),
    rank: RANKS[levels.filter((l) => l.complete).length],
    ladder: RANKS.slice(0, levels.length + 1),
    levels,
    tour: { steps, seen: steps.filter((x) => s.tour.includes(x)) },
  };
}

const sum = (m: { points: number }[]) => m.reduce((a, x) => a + x.points, 0);

/** Pure state change for an action. "check" changes nothing by itself: see act(). */
export function applyAction(s: OnboardingState, a: OnboardingAction, role: Role, now = new Date().toISOString()): OnboardingState {
  switch (a.action) {
    case "start":
      return { ...s, startedAt: s.startedAt ?? now, dismissedAt: undefined };
    case "skip":
      return { ...s, skippedAt: now };
    case "dismiss":
      return { ...s, dismissedAt: now };
    case "tour": {
      const tour = s.tour.includes(a.step) ? s.tour : [...s.tour, a.step];
      const finished = tourStepsFor(role).every((x) => tour.includes(x));
      return { ...s, tour, done: finished && !s.done.tour ? { ...s.done, tour: now } : s.done };
    }
    case "check":
      return s;
  }
}

// ------------------------------------------------------------------ detection from real records

/**
 * Tasks don't record who created them. Follow-ups made by the call and message automations are due a number of hours
 * from "now", to the millisecond; a due date picked in a form is a whole minute (or empty).
 */
export const typedByPerson = (t: { dueAt: Date | null }) => !t.dueAt || t.dueAt.getTime() % 60_000 === 0;

/**
 * Which of these missions are done, according to the database. One indexed, early-exit query per mission that is
 * still open. Demo records never count: the seed writes no activity in anyone's name, tags its leads "demo", gives
 * its tasks no lead, and starts its listing descriptions with "Demo listing".
 *
 * Level 2 is personal (things this user did). Level 3 describes the agency, so it is shared by its managers.
 */
async function detect(user: CurrentUser, open: MissionId[]): Promise<MissionId[]> {
  const organizationId = user.organizationId;
  const did = (where: Prisma.ActivityWhereInput) => db.activity.findFirst({ where: { organizationId, userId: user.id, leadId: { not: null }, ...where }, select: { id: true } });
  const checks: Record<Exclude<MissionId, "tour">, () => unknown> = {
    lead: () => did({ type: "system", title: { startsWith: "Lead created from" } }),
    note: () => did({ type: "note" }),
    stage: () => did({ type: "stage_change", title: { startsWith: "Stage:" } }),
    visit: () => did({ type: "visit", title: { startsWith: "Site visit booked" } }),
    deal: () => did({ type: "system", title: { startsWith: "Deal opened" } }),
    task: async () => (await db.task.findMany({ where: { organizationId, userId: user.id, leadId: { not: null } }, orderBy: { createdAt: "desc" }, take: 50, select: { dueAt: true } })).some(typedByPerson),
    property: () => db.property.findFirst({ where: { organizationId, OR: [{ description: null }, { NOT: { description: { startsWith: "Demo listing" } } }] }, select: { id: true } }),
    team: () => db.user.findFirst({ where: { organizationId, id: { not: user.id } }, select: { id: true } }),
    channel: () => {
      const s = secretStatus(user.organization);
      return (s.twilioAccountSid && s.twilioAuthToken) || s.smtpUrl || s.facebookPageToken;
    },
    assistant: () => secretStatus(user.organization).anthropicApiKey,
    // An enquiry that arrived through the hosted form or widget, not one typed in by staff
    form: () =>
      db.lead.findFirst({
        where: {
          organizationId,
          OR: [{ source: { startsWith: "form" } }, { source: { startsWith: "website" } }],
          NOT: { tags: { has: "demo" } },
          activities: { some: { userId: null, type: "system", title: { startsWith: "Lead created from" } } },
        },
        select: { id: true },
      }),
  };
  const found = await Promise.all(open.map(async (id) => (id !== "tour" && (await checks[id]()) ? id : null)));
  return found.filter((id) => id !== null);
}

function viewer(user: CurrentUser, practiceLeadId?: string | null): Viewer {
  const platform = getSecrets({ secrets: null });
  return {
    role: user.role,
    createdAt: user.createdAt,
    slug: user.organization.slug,
    gated: needsAcceptance(user),
    provided: { channel: Boolean(platform.twilioAccountSid && platform.twilioAuthToken), assistant: Boolean(platform.anthropicApiKey) },
    practiceLeadId,
  };
}

/** A lead to practise on: a demo one when there is one (demo leads are never contacted), else the newest. */
async function practiceLead(user: CurrentUser) {
  const where: Prisma.LeadWhereInput = { ...leadScope(user), isSpam: false, anonymizedAt: null, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] } };
  const pick = (w: Prisma.LeadWhereInput) => db.lead.findFirst({ where: w, orderBy: { createdAt: "desc" }, select: { id: true } });
  return ((await pick({ ...where, tags: { has: "demo" } })) ?? (await pick(where)))?.id ?? null;
}

const openMissions = (p: Progress) => p.levels.flatMap((l) => l.missions.filter((m) => !m.doneAt).map((m) => m.id));

/** Saved progress only, no queries: safe to call on every page. */
export function savedProgress(user: CurrentUser): Progress {
  return buildProgress(viewer(user), parseState(user.onboarding));
}

/** Progress including anything done since the last check. Reads only. */
export async function currentProgress(user: CurrentUser): Promise<Progress> {
  const s = parseState(user.onboarding);
  const now = new Date().toISOString();
  const [found, lead] = await Promise.all([detect(user, openMissions(buildProgress(viewer(user), s))), practiceLead(user)]);
  return buildProgress(viewer(user, lead), { ...s, done: { ...Object.fromEntries(found.map((id) => [id, now])), ...s.done } });
}

/** Applies an action to the signed-in user's own record and returns the new progress. */
export async function act(user: CurrentUser, action: OnboardingAction): Promise<ProgressUpdate> {
  const [found, lead] = action.action === "check" ? await Promise.all([detect(user, openMissions(savedProgress(user))), practiceLead(user)]) : [[], await practiceLead(user)];
  const v = viewer(user, lead);
  // Lock the row: a tour step and a progress check can arrive together, and neither may undo the other
  const [before, after] = await db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ onboarding: unknown }[]>`SELECT onboarding FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const prev = parseState(row?.onboarding);
    const now = new Date().toISOString();
    const next = { ...applyAction(prev, action, user.role, now) };
    for (const id of found) if (!next.done[id]) next.done = { ...next.done, [id]: now };
    if (JSON.stringify(next) !== JSON.stringify(prev)) await tx.user.update({ where: { id: user.id }, data: { onboarding: next } });
    return [buildProgress(v, prev), buildProgress(v, next)];
  });
  const wasOpen = new Set(openMissions(before));
  return {
    ...after,
    fresh: after.levels.flatMap((l) => l.missions.filter((m) => m.doneAt && wasOpen.has(m.id)).map((m) => m.id)),
    levelUp: after.levels.findLast((l) => l.complete && !before.levels.find((b) => b.id === l.id)?.complete)?.id ?? null,
  };
}
