import { requireUser, leadScope } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Board } from "./board";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const user = await requireUser();
  const leads = await db.lead.findMany({
    where: { ...leadScope(user), isSpam: false },
    orderBy: { score: "desc" },
    take: 1000,
    select: { id: true, name: true, stage: true, score: true, budgetMax: true, dealValue: true, locations: true, source: true, heatScore: true },
  });
  return (
    <>
      <PageHeader title="Pipeline" subtitle="Drag cards between stages. Moving to Won asks for the deal value." />
      <Board initial={leads} currency={user.organization.currency} />
    </>
  );
}
