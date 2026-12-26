/** A11 — Learns each agency's spam patterns from leads the team marks as spam (Naive Bayes). */
import type { Lead, Organization } from "@prisma/client";
import { db } from "../db";
import { getSettings } from "../settings";
import { predictNB, trainNB, type NBModel } from "./text";
import { loadModel, saveModel } from "./store";

export function leadDoc(l: Pick<Lead, "name" | "email" | "source" | "notes" | "phoneNormalized">) {
  const domain = l.email?.split("@")[1] ?? "noemail";
  return [l.name, `domain_${domain.replace(/\W/g, "_")}`, `src_${l.source.replace(/\W/g, "_")}`, l.phoneNormalized ? "hasphone" : "nophone", (l.notes ?? "").slice(0, 400)].join(" ");
}

export const MIN_SPAM = 10;
export const MIN_HAM = 30;

export async function trainSpam(organizationId: string) {
  const leads = await db.lead.findMany({
    where: { organizationId, anonymizedAt: null, NOT: { tags: { has: "demo" } } },
    select: { name: true, email: true, source: true, notes: true, phoneNormalized: true, isSpam: true },
    take: 10000,
  });
  const spam = leads.filter((l) => l.isSpam).length;
  const ham = leads.length - spam;
  if (spam < MIN_SPAM || ham < MIN_HAM) return { trained: false, spam, ham };
  const model = trainNB(leads.map((l) => ({ text: leadDoc(l), label: l.isSpam ? "spam" : "ham" })));
  await saveModel(organizationId, "spam", model, { spam, ham });
  return { trained: true, spam, ham };
}

export async function spamProbability(organizationId: string, l: Pick<Lead, "name" | "email" | "source" | "notes" | "phoneNormalized">) {
  const model = await loadModel<NBModel>(organizationId, "spam");
  if (!model) return null;
  return predictNB(model, leadDoc(l)).probs.spam ?? 0;
}

/** A11 (spam learner) — runs synchronously at lead creation (microseconds). */
export async function learnedSpamCheck(org: Organization, l: Pick<Lead, "name" | "email" | "source" | "notes" | "phoneNormalized">) {
  if (!getSettings(org).ml.spamLearner) return null;
  try {
    return await spamProbability(org.id, l);
  } catch {
    return null;
  }
}
