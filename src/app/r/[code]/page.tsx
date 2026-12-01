import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LeadCaptureForm } from "@/components/public-forms";

export default async function Referral({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const lead = await db.lead.findUnique({ where: { referralCode: code }, include: { organization: true } });
  if (!lead) notFound();
  const org = lead.organization;
  return (
    <div className="flex min-h-screen items-center justify-center p-4" style={{ ["--brand" as string]: org.brandColor }}>
      <div className="card w-full max-w-md p-6">
        <p className="text-sm text-brand">🎁 Invited by {lead.name.split(" ")[0]}</p>
        <h1 className="mt-1 text-xl font-semibold">{org.name}</h1>
        <p className="mb-5 text-sm text-muted">{lead.name.split(" ")[0]} found their property with us and thought we could help you too. Tell us what you need.</p>
        <LeadCaptureForm slug={org.slug} referral={code} source="referral" />
      </div>
    </div>
  );
}
