import { describe, expect, it } from "vitest";
import { MISSIONS, RANKS, RELEASED_AT, TOUR_STEPS, applyAction, buildProgress, onboardingAction, parseState, tourStepsFor, typedByPerson, type OnboardingState, type Viewer } from "@/lib/onboarding";
import { RANKS as CLIENT_RANKS } from "@/components/onboarding/ranks";
import { TOUR, placePanel, spotlight } from "@/components/onboarding/steps";

const NOW = "2027-01-05T10:00:00.000Z";
const empty: OnboardingState = { tour: [], done: {} };
const viewer = (v: Partial<Viewer> = {}): Viewer => ({ role: "OWNER", createdAt: new Date("2027-01-01"), slug: "acme", gated: false, provided: { channel: false, assistant: false }, ...v });
const ids = (v: Viewer) => buildProgress(v, empty).levels.map((l) => [l.id, l.missions.map((m) => m.id)]);
const allDone = Object.fromEntries(MISSIONS.map((m) => [m.id, NOW]));

describe("missions by role", () => {
  it("gives owners all three levels, worth 1,000 points", () => {
    expect(ids(viewer()).map(([l]) => l)).toEqual(["orientation", "deal", "agency"]);
    expect(buildProgress(viewer(), empty).total).toBe(1000);
  });
  it("shows managers only the agency missions they can do", () => {
    expect(ids(viewer({ role: "MANAGER" })).at(-1)).toEqual(["agency", ["property", "form"]]);
  });
  it.each(["AGENT", "TELECALLER"] as const)("has no agency level or settings step for %s", (role) => {
    const p = buildProgress(viewer({ role }), empty);
    expect(p.levels.map((l) => l.id)).toEqual(["orientation", "deal"]);
    expect(p.ladder).toEqual(["trainee", "associate", "consultant"]);
    expect(p.tour.steps).not.toContain("settings");
  });
  it("leaves out connections the platform already supplies", () => {
    const agency = ids(viewer({ provided: { channel: true, assistant: true } })).at(-1)![1];
    expect(agency).toEqual(["property", "team", "form"]);
  });
  it("sends people to places they can open", () => {
    const form = (role: Viewer["role"]) => buildProgress(viewer({ role }), empty).levels.at(-1)!.missions.at(-1)!.href;
    expect(form("ADMIN")).toBe("/app/settings?tab=developers");
    expect(form("MANAGER")).toBe("/f/acme");
    const note = (practiceLeadId?: string) => buildProgress(viewer({ practiceLeadId }), empty).levels[1].missions.find((m) => m.id === "note")!.href;
    expect(note()).toBe("/app/leads");
    expect(note("abc")).toBe("/app/leads/abc");
  });
});

describe("points, rank and completion", () => {
  it("adds up verified missions and ranks up per finished level", () => {
    const p = buildProgress(viewer(), { ...empty, done: { tour: NOW, note: NOW } });
    expect([p.points, p.rank, p.complete, p.completedAt]).toEqual([150, "associate", false, null]);
  });
  it("completes with the date of the last mission", () => {
    const p = buildProgress(viewer(), { ...empty, done: { ...allDone, form: "2027-02-01T00:00:00.000Z" } });
    expect([p.points, p.rank, p.complete, p.completedAt]).toEqual([1000, "partner", true, "2027-02-01T00:00:00.000Z"]);
    expect(buildProgress(viewer({ role: "AGENT" }), { ...empty, done: allDone }).rank).toBe("consultant");
  });
  it("ignores unknown or foreign mission ids in stored data", () => {
    expect(buildProgress(viewer({ role: "AGENT" }), { ...empty, done: { cheat: NOW, team: NOW } }).points).toBe(0);
  });
});

describe("welcome dialog", () => {
  const welcome = (v: Partial<Viewer>, s: Partial<OnboardingState> = {}) => buildProgress(viewer(v), { ...empty, ...s }).welcome;
  it("is offered once to accounts created after the release", () => {
    expect(welcome({})).toBe(true);
    expect(welcome({ createdAt: RELEASED_AT })).toBe(true);
    expect(welcome({}, { skippedAt: NOW })).toBe(false);
    expect(welcome({}, { startedAt: NOW })).toBe(false);
  });
  it("never appears for older accounts or before the terms are accepted", () => {
    expect(welcome({ createdAt: new Date(RELEASED_AT.getTime() - 1) })).toBe(false);
    expect(welcome({ gated: true })).toBe(false);
  });
});

describe("actions", () => {
  it("accepts no points, missions or unknown steps from the browser", () => {
    for (const bad of [{ action: "complete", mission: "deal" }, { action: "check", points: 500 }, { action: "check", done: { deal: NOW } }, { action: "tour", step: "nope" }, { action: "tour" }, {}])
      expect(onboardingAction.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
  it("completes the tour only when every step for the role was seen", () => {
    let s = empty;
    for (const step of tourStepsFor("AGENT").slice(0, -1)) s = applyAction(s, { action: "tour", step }, "AGENT", NOW);
    expect(s.done.tour).toBeUndefined();
    s = applyAction(s, { action: "tour", step: "account" }, "AGENT", NOW);
    expect(s.done.tour).toBe(NOW);
    expect(applyAction(s, { action: "tour", step: "account" }, "AGENT", "2028-01-01T00:00:00.000Z")).toEqual(s);
  });
  it("starting again brings a dismissed tracker back and keeps the first start date", () => {
    const s = applyAction({ ...empty, startedAt: NOW, dismissedAt: NOW }, { action: "start" }, "OWNER", "2028-01-01T00:00:00.000Z");
    expect(s).toEqual({ ...empty, startedAt: NOW, dismissedAt: undefined });
  });
  it("a check alone never changes anything", () => expect(applyAction(empty, { action: "check" }, "OWNER", NOW)).toBe(empty));
});

describe("stored state", () => {
  it.each([null, undefined, {}, [], "x", { tour: "x" }, { done: { deal: true } }, { startedAt: "yesterday" }])("survives %j", (raw) => expect(parseState(raw)).toMatchObject({ tour: [], done: {} }));
  it("round-trips", () => {
    const s = { startedAt: NOW, tour: ["nav"], done: { tour: NOW } };
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe("tasks made by automations", () => {
  it("are told apart by their due time", () => {
    expect(typedByPerson({ dueAt: null })).toBe(true);
    expect(typedByPerson({ dueAt: new Date("2027-01-05T10:30:00.000Z") })).toBe(true);
    expect(typedByPerson({ dueAt: new Date("2027-01-05T10:30:12.345Z") })).toBe(false);
  });
});

describe("tour layout", () => {
  it("has a definition for every step, and the same ranks on both sides", () => {
    expect(Object.keys(TOUR).sort()).toEqual([...TOUR_STEPS].sort());
    expect(CLIENT_RANKS).toEqual(RANKS);
  });
  const panels = { width: 351, height: 230 };
  const phone = { width: 375, height: 740 };
  const desk = { width: 1440, height: 900 };
  const inside = (at: { top: number; left: number }, v: typeof phone) => at.top >= 0 && at.left >= 0 && at.top + panels.height <= v.height && at.left + panels.width <= v.width;
  it.each([
    ["header button, phone", { top: 8, left: 330, width: 40, height: 40 }, phone],
    ["bottom bar, phone", { top: 680, left: 0, width: 375, height: 60 }, phone],
    ["tall list, phone", { top: 130, left: 16, width: 343, height: 4000 }, phone],
    ["whole page, desktop", { top: 120, left: 24, width: 1392, height: 3000 }, desk],
    ["menu bar, desktop", { top: 56, left: 0, width: 1440, height: 45 }, desk],
    ["account, desktop", { top: 10, left: 1380, width: 36, height: 36 }, desk],
  ])("keeps the panel on screen and off the target: %s", (_n, box, view) => {
    const spot = spotlight(box, view);
    const at = placePanel(spot, panels, view);
    expect(inside(at, view)).toBe(true);
    expect(at.top >= spot.top + spot.height || at.top + panels.height <= spot.top || at.left >= spot.left + spot.width || at.left + panels.width <= spot.left).toBe(true);
  });
  it("centres the panel when there is no target", () => expect(placePanel(null, panels, desk)).toEqual({ top: 335, left: 544.5 }));
});
