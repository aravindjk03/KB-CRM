import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { createLead } from "@/lib/leads";
import { HttpError } from "@/lib/errors";
import { parseBudget } from "@/lib/ml/extract";
import { audit } from "@/lib/audit";

const YES = /^(y|yes|true|1|opted[ _-]?in|haan|ஆம்)$/i;

/**
 * Bulk import (from CSV parsed client-side). Imported leads skip the speed-to-lead automation.
 * Consent is never assumed: a row is contactable only if it has a consent column saying yes,
 * or the importer explicitly confirms that every contact in the file opted in.
 */
export const POST = route("manager", async (req, user) => {
  const { rows, allConsented } = await body(req, z.object({ rows: z.array(z.record(z.string(), z.string())).max(5000), allConsented: z.boolean().optional() }));
  let created = 0, duplicates = 0, failed = 0, stopped = false;
  const errors: { row: number; error: string }[] = [];
  const fail = (row: number, error: string) => {
    failed++;
    if (errors.length < 100) errors.push({ row, error });
  };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNo = i + 2; // 1-based, after the header line
    const get = (...keys: string[]) => keys.map((k) => r[k] ?? r[k.toLowerCase()]).find((v) => v && v.trim())?.trim();
    const name = get("name", "Name", "full_name");
    if (!name) { fail(rowNo, "missing name"); continue; }
    const phone = get("phone", "Phone", "mobile", "Mobile");
    const email = get("email", "Email");
    if (!phone && !email) { fail(rowNo, "needs a phone or email"); continue; }
    const budgetRaw = get("budget", "Budget", "budgetMax");
    const budget = budgetRaw ? (/^\d+$/.test(budgetRaw.replace(/,/g, "")) ? Number(budgetRaw.replace(/,/g, "")) : (parseBudget(budgetRaw).budgetMax ?? parseBudget(budgetRaw).budgetMin ?? null)) : null;
    const consentCell = get("consent", "Consent", "opt_in", "optin");
    const consent = allConsented === true || (consentCell ? YES.test(consentCell) : false);
    try {
      const res = await createLead(user.organization, {
        name,
        phone,
        email: email || null,
        source: get("source", "Source") || "import",
        budgetMax: budget && budget > 0 && budget <= 2_000_000_000 ? budget : null,
        locations: (get("location", "Location", "locations") || "").split(/[;,|]/).map((s) => s.trim()).filter(Boolean),
        notes: get("notes", "Notes"),
        consent,
      }, { userId: user.id, skipAutomation: true });
      if (res.duplicate) duplicates++; else created++;
    } catch (e) {
      if (e instanceof HttpError && e.status === 402) {
        // plan limit reached: stop instead of failing every remaining row the same way
        fail(rowNo, e.message);
        failed += rows.length - i - 1;
        stopped = true;
        break;
      }
      fail(rowNo, e instanceof HttpError || e instanceof z.ZodError ? (e instanceof z.ZodError ? e.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") : e.message) : "could not be saved");
      if (!(e instanceof HttpError) && !(e instanceof z.ZodError)) console.error("import row failed", e);
    }
  }
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "lead.import", { type: "lead", id: "bulk" }, { rows: rows.length, created, duplicates, failed, allConsented: allConsented === true });
  return json({ created, duplicates, failed, errors, stopped });
});
