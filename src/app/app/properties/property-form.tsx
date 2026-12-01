"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";
import { useT } from "@/i18n/client";
import { Plus } from "lucide-react";

export type PropertyData = {
  id?: string;
  title?: string;
  description?: string | null;
  listingType?: string;
  propertyType?: string;
  status?: string;
  price?: number;
  areaSqft?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  locality?: string;
  city?: string;
  address?: string | null;
  amenities?: string[];
  images?: string[];
  brochureUrl?: string | null;
  tourUrl?: string | null;
  ownerId?: string | null;
};

export function PropertyForm({ owners, initial }: { owners: { id: string; name: string }[]; initial?: PropertyData }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = initial ?? {};
  return (
    <>
      <button className={initial ? "btn-secondary" : "btn-primary"} onClick={() => setOpen(true)}>{initial ? t("common.edit") : <><Plus className="h-4 w-4" />{t("props.add")}</>}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("common.edit") : t("props.add")}>
        <form
          className="grid max-h-[75vh] grid-cols-2 gap-3 overflow-y-auto pr-1"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
            const list = (k: string, sep: RegExp) => String(f.get(k) || "").split(sep).map((s) => s.trim()).filter(Boolean);
            setBusy(true);
            setErr(null);
            try {
              const payload = {
                title: f.get("title"),
                description: f.get("description") || null,
                listingType: f.get("listingType"),
                propertyType: f.get("propertyType"),
                status: f.get("status"),
                price: Number(f.get("price")),
                areaSqft: num("areaSqft"),
                bedrooms: num("bedrooms"),
                bathrooms: num("bathrooms"),
                locality: f.get("locality"),
                city: f.get("city"),
                address: f.get("address") || null,
                amenities: list("amenities", /,/),
                images: list("images", /\s+/),
                brochureUrl: f.get("brochureUrl") || "",
                tourUrl: f.get("tourUrl") || "",
                ownerId: f.get("ownerId") || null,
              };
              if (initial?.id) await api(`/api/properties/${initial.id}`, "PATCH", payload);
              else {
                const r = await api<{ property: { id: string } }>("/api/properties", "POST", payload);
                router.push(`/app/properties/${r.property.id}`);
              }
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="col-span-2"><label className="label">Title *</label><input name="title" required defaultValue={p.title} className="input" placeholder="Skyline Residency 3BHK" /></div>
          <div><label className="label">Listing</label><select name="listingType" defaultValue={p.listingType ?? "SALE"} className="input"><option value="SALE">For sale</option><option value="RENT">For rent</option></select></div>
          <div><label className="label">Type</label><select name="propertyType" defaultValue={p.propertyType ?? "apartment"} className="input">{["apartment", "villa", "independent house", "plot", "office", "shop", "warehouse", "farmland"].map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="label">Price * {p.listingType === "RENT" ? "(per month)" : ""}</label><input name="price" type="number" min="1" required defaultValue={p.price} className="input" /></div>
          <div><label className="label">Status</label><select name="status" defaultValue={p.status ?? "AVAILABLE"} className="input">{["AVAILABLE", "ON_HOLD", "SOLD", "RENTED", "DRAFT"].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className="label">Area (sqft)</label><input name="areaSqft" type="number" defaultValue={p.areaSqft ?? ""} className="input" /></div>
          <div><label className="label">Bedrooms</label><input name="bedrooms" type="number" defaultValue={p.bedrooms ?? ""} className="input" /></div>
          <div><label className="label">Bathrooms</label><input name="bathrooms" type="number" defaultValue={p.bathrooms ?? ""} className="input" /></div>
          <div><label className="label">Owner</label><select name="ownerId" defaultValue={p.ownerId ?? ""} className="input"><option value="">—</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
          <div><label className="label">Locality *</label><input name="locality" required defaultValue={p.locality} className="input" /></div>
          <div><label className="label">City *</label><input name="city" required defaultValue={p.city} className="input" /></div>
          <div className="col-span-2"><label className="label">Address</label><input name="address" defaultValue={p.address ?? ""} className="input" /></div>
          <div className="col-span-2"><label className="label">Amenities (comma separated)</label><input name="amenities" defaultValue={p.amenities?.join(", ")} className="input" /></div>
          <div className="col-span-2"><label className="label">Image URLs (space or new-line separated)</label><textarea name="images" defaultValue={p.images?.join("\n")} rows={2} className="input" /></div>
          <div><label className="label">Brochure URL</label><input name="brochureUrl" type="url" defaultValue={p.brochureUrl ?? ""} className="input" /></div>
          <div><label className="label">360° tour URL</label><input name="tourUrl" type="url" defaultValue={p.tourUrl ?? ""} className="input" /></div>
          <div className="col-span-2"><label className="label">Description / notes</label><textarea name="description" defaultValue={p.description ?? ""} rows={3} className="input" /></div>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full" disabled={busy}>{busy ? t("common.working") : t("common.save")}</button></div>
        </form>
      </Modal>
    </>
  );
}
