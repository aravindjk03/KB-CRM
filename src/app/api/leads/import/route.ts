import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { createLead } from "@/lib/leads";

/** Bulk import (from CSV parsed client-side). Imported leads skip the speed-to-lead automation. */
export const POST = route("manager", async (req, user) => {
  const { rows } = await body(req, z.object({ rows: z.array(z.record(z.string(), z.string())).max(5000) }));
  let created = 0, duplicates = 0, failed = 0;
  for (const r of rows) {
    const get = (...keys: string[]) => keys.map((k) => r[k] ?? r[k.toLowerCase()]).find((v) => v && v.trim());
    const name = get("name", "Name", "full_name");
    if (!name) { failed++; continue; }
    try {
      const res = await createLead(user.organization, {
        name,
        phone: get("phone", "Phone", "mobile", "Mobile"),
        email: get("email", "Email") || null,
        source: get("source", "Source") || "import",
        budgetMax: Number(get("budget", "Budget", "budgetMax")) || null,
        locations: (get("location", "Location", "locations") || "").split(/[;,|]/).map((s) => s.trim()).filter(Boolean),
        notes: get("notes", "Notes"),
      }, { userId: user.id, skipAutomation: true });
      if (res.duplicate) duplicates++; else created++;
    } catch { failed++; }
  }
  return json({ created, duplicates, failed });
});
