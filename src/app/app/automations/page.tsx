import { redirect } from "next/navigation";
import { requireUser, isAdmin, isManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { daysAgo } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { PageHeader, SectionNav } from "@/components/ui";
import { date, label } from "@/components/labels";
import { getT } from "@/i18n/server";
import { LOCALE } from "@/i18n";
import { AssistantSettings, LeadAutomation, SequenceEditor, TemplateSettings } from "./automation-client";
import { MlAutomations } from "./ml-client";

export const metadata = { title: "Automations" };

const TABS = ["leads", "assistant", "templates", "sequences", "predictions"] as const;

export default async function AutomationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { t, lang } = await getT();
  if (!isManager(user)) redirect("/app");
  const { tab: asked } = await searchParams;
  const tab = TABS.find((x) => x === asked) ?? "leads";
  const s = getSettings(user.organization);
  const canEdit = isAdmin(user);
  const where = { organizationId: user.organizationId };
  const sequences = tab === "sequences" ? await db.sequence.findMany({ where, orderBy: { createdAt: "asc" }, include: { _count: { select: { enrollments: true } } } }) : [];
  const jobs = tab === "sequences" ? await db.job.groupBy({ by: ["status"], where: { ...where, createdAt: { gte: daysAgo(7) } }, _count: true }) : [];
  const models = tab === "predictions" ? await db.mlModel.findMany({ where, select: { kind: true, trainedAt: true } }) : [];
  return (
    <>
      <PageHeader title={t("auto.title")} subtitle={t("auto.subtitle")} />
      <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,48rem)] lg:gap-8">
        <SectionNav label={t("auto.title")} current={tab} items={TABS.map((id) => ({ id, label: t(`auto.tab.${id}`) }))} />
        <div className="space-y-4">
          {!canEdit && tab !== "sequences" && <p className="text-sm text-muted">{t("auto.readOnly")}</p>}
          {tab === "leads" && <LeadAutomation initial={s.automation} canEdit={canEdit} />}
          {tab === "assistant" && <AssistantSettings initial={s.ai} canEdit={canEdit} />}
          {tab === "templates" && <TemplateSettings initial={s.templates} canEdit={canEdit} />}
          {tab === "predictions" && <MlAutomations initial={s.ml} canEdit={canEdit} trained={Object.fromEntries(models.map((m) => [m.kind, date(m.trainedAt, LOCALE[lang], user.organization.timezone)]))} />}
          {tab === "sequences" && (
            <>
              <p className="text-sm text-muted">{t("auto.seqHint")}</p>
              {sequences.map((q) => <SequenceEditor key={q.id} sequence={JSON.parse(JSON.stringify(q))} />)}
              <SequenceEditor />
              {jobs.length > 0 && <p className="text-xs text-muted">{t("auto.jobs")}: {jobs.map((j) => `${label(t, "jobStatus", j.status)} ${j._count}`).join(", ")}</p>}
            </>
          )}
        </div>
      </div>
    </>
  );
}
