import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Board } from "./board";
import { NewLead } from "../leads/lead-forms";
import { getT } from "@/i18n/server";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const user = await requireUser();
  const { t } = await getT();
  const leads = await db.lead.findMany({
    where: { ...leadScope(user), isSpam: false },
    orderBy: { score: "desc" },
    take: 1000,
    select: { id: true, name: true, stage: true, score: true, budgetMax: true, dealValue: true, locations: true, source: true, heatScore: true, assignedTo: { select: { name: true } } },
  });
  return (
    <>
      <PageHeader title={t("pipeline.title")} subtitle={t("pipeline.subtitle")} actions={<NewLead />} />
      <Board initial={leads.map(({ assignedTo, ...l }) => ({ ...l, agent: assignedTo?.name ?? null }))} currency={user.organization.currency} />
    </>
  );
}
