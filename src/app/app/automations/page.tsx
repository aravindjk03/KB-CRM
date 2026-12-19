import { daysAgo } from "@/lib/format";
import { redirect } from "next/navigation";
import { requireUser, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { AutomationSettings, SequenceEditor } from "./automation-client";
import { MlAutomations } from "./ml-client";
import { getT } from "@/i18n/server";


export const metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const user = await requireUser();
  const { t } = await getT();
  if (!isManager(user)) redirect("/app");
  const sequences = await db.sequence.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "asc" }, include: { _count: { select: { enrollments: true } } } });
  const jobs = await db.job.groupBy({ by: ["status"], where: { organizationId: user.organizationId, createdAt: { gte: daysAgo(7) } }, _count: true });
  return (
    <>
      <PageHeader title={t("auto.title")} subtitle={t("auto.subtitle")} />
      <MlAutomations
        initial={getSettings(user.organization).ml}
        canEdit={user.role === "OWNER" || user.role === "ADMIN"}
        models={(await db.mlModel.findMany({ where: { organizationId: user.organizationId }, select: { kind: true, trainedAt: true, metrics: true } })).map((m) => ({ kind: m.kind, trainedAt: m.trainedAt.toISOString(), metrics: m.metrics as Record<string, unknown> | null }))}
      />
      <AutomationSettings settings={getSettings(user.organization)} canEdit={user.role === "OWNER" || user.role === "ADMIN"} />
      <h2 className="mb-3 mt-10 text-lg font-semibold">{t("auto.sequences")}</h2>
      <p className="mb-4 text-sm text-muted">Variables: <code>{"{{name}} {{agency}} {{agentName}} {{link}}"}</code> — <code>{"{{link}}"}</code> becomes a personal tracked link. Sequences stop automatically once a visit is booked.</p>
      <div className="space-y-4">
        {sequences.map((s) => <SequenceEditor key={s.id} sequence={JSON.parse(JSON.stringify(s))} />)}
        <SequenceEditor />
      </div>
      <p className="mt-6 text-xs text-muted">Background jobs (7 days): {jobs.map((j) => `${j.status.toLowerCase()} ${j._count}`).join(" · ") || "none"}</p>
    </>
  );
}
