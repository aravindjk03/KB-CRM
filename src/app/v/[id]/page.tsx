import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Feedback } from "./feedback";
import { brandStyle } from "@/lib/brand";

export const metadata = { robots: { index: false, follow: false } };

export default async function VisitFeedback({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await db.siteVisit.findUnique({ where: { id }, include: { property: true, organization: true } });
  if (!v) notFound();
  return (
    <div className="flex min-h-screen items-center justify-center p-4" style={brandStyle(v.organization.brandColor)}>
      <div className="card w-full max-w-md p-6">
        <h1 className="text-xl font-semibold">How was your visit?</h1>
        <p className="mb-5 text-sm text-muted">{v.property?.title ?? "Your site visit"} with {v.organization.name}</p>
        {v.rating ? <p>Thanks — you rated it {v.rating}/5.</p> : <Feedback id={id} />}
      </div>
    </div>
  );
}
