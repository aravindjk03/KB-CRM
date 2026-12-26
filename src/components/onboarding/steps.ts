import type { TourStep } from "@/lib/onboarding";
import type { Key } from "@/i18n";

/** `path` "lead" is the practice lead. The first target that is visible wins, so one step covers desktop, tablet and phone. */
export const TOUR: Record<TourStep, { path?: string; targets: { name: string; body: Key }[] }> = {
  dashboard: { path: "/app", targets: [{ name: "today", body: "guide.t.dashboardBody" }] },
  nav: {
    targets: [
      { name: "nav", body: "guide.t.navBody" },
      { name: "nav-bottom", body: "guide.t.navPhone" },
      { name: "nav-mobile", body: "guide.t.navTablet" },
    ],
  },
  leads: { path: "/app/leads", targets: [{ name: "leads-list", body: "guide.t.leadsBody" }] },
  record: { path: "lead", targets: [{ name: "lead-actions", body: "guide.t.recordBody" }] },
  pipeline: { path: "/app/pipeline", targets: [{ name: "pipeline-board", body: "guide.t.pipelineBody" }] },
  properties: { path: "/app/properties", targets: [{ name: "properties-list", body: "guide.t.propertiesBody" }] },
  visits: { path: "/app/visits", targets: [{ name: "visits-upcoming", body: "guide.t.visitsBody" }] },
  settings: { path: "/app/settings", targets: [{ name: "settings-tabs", body: "guide.t.settingsBody" }] },
  alerts: { targets: [{ name: "alerts", body: "guide.t.alertsBody" }] },
  account: { targets: [{ name: "account", body: "guide.t.accountBody" }] },
};

export type Box = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };

const GAP = 12;
const EDGE = 12;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/** The part of a target to light up: padded, inside the viewport, and cut short when a tall one would leave the panel no room. */
export function spotlight(r: Box, view: Size, panelHeight = 0): Box {
  const pad = 6;
  const top = clamp(r.top - pad, 4, view.height - 24);
  const left = clamp(r.left - pad, 4, view.width - 24);
  const room = view.height - top - panelHeight - GAP - EDGE;
  const bottom = Math.min(r.top + r.height + pad, view.height - 4, top + Math.min(view.height * 0.5, room > 80 ? room : Infinity));
  const right = Math.min(r.left + r.width + pad, view.width - 4);
  return { top, left, width: Math.max(20, right - left), height: Math.max(20, bottom - top) };
}

/** Where the panel goes: under the target, else above, else beside it, else over its lower edge. Centred without a target. */
export function placePanel(spot: Box | null, panel: Size, view: Size): { top: number; left: number } {
  const maxTop = view.height - panel.height - EDGE;
  const maxLeft = view.width - panel.width - EDGE;
  if (!spot) return { top: clamp((view.height - panel.height) / 2, EDGE, maxTop), left: clamp((view.width - panel.width) / 2, EDGE, maxLeft) };
  const left = clamp(spot.left, EDGE, maxLeft);
  const below = spot.top + spot.height + GAP;
  if (below <= maxTop) return { top: below, left };
  const above = spot.top - GAP - panel.height;
  if (above >= EDGE) return { top: above, left };
  const top = clamp(spot.top, EDGE, maxTop);
  if (spot.left + spot.width + GAP <= maxLeft) return { top, left: spot.left + spot.width + GAP };
  if (spot.left - GAP - panel.width >= EDGE) return { top, left: spot.left - GAP - panel.width };
  return { top: clamp(maxTop, EDGE, maxTop), left };
}
