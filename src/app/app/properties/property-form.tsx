"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, message, Modal } from "@/components/client";
import { label } from "@/components/labels";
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
      <button data-tour={initial ? undefined : "property-new"} className={initial ? "btn-secondary" : "btn-primary"} onClick={() => setOpen(true)}>{initial ? t("common.edit") : <><Plus className="h-4 w-4" aria-hidden />{t("props.add")}</>}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("props.edit") : t("props.add")}>
        <form
          className="grid grid-cols-2 gap-x-3 gap-y-4"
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
                brochureUrl: f.get("brochureUrl") || null,
                tourUrl: f.get("tourUrl") || null,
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
              setErr(message(x));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block col-span-2"><span className="label">{t("props.fTitle")} *</span><input name="title" required defaultValue={p.title} className="input" placeholder="Skyline Residency 3BHK" /></label>
          <label className="block"><span className="label">{t("props.fListing")}</span><select name="listingType" defaultValue={p.listingType ?? "SALE"} className="input"><option value="SALE">{t("props.forSale")}</option><option value="RENT">{t("props.forRent")}</option></select></label>
          <label className="block"><span className="label">{t("props.fType")}</span><select name="propertyType" defaultValue={p.propertyType ?? "apartment"} className="input">{["apartment", "villa", "independent house", "plot", "office", "shop", "warehouse", "farmland"].map((x) => <option key={x} value={x}>{label(t, "propType", x)}</option>)}</select></label>
          <label className="block"><span className="label">{t("props.fPrice")} * {p.listingType === "RENT" ? t("props.perMonth") : ""}</span><input name="price" type="number" min="1" required defaultValue={p.price} className="input" /></label>
          <label className="block"><span className="label">{t("props.fStatus")}</span><select name="status" defaultValue={p.status ?? "AVAILABLE"} className="input">{["AVAILABLE", "ON_HOLD", "SOLD", "RENTED", "DRAFT"].map((s) => <option key={s} value={s}>{label(t, "propStatus", s)}</option>)}</select></label>
          <label className="block"><span className="label">{t("props.fArea")}</span><input name="areaSqft" type="number" defaultValue={p.areaSqft ?? ""} className="input" /></label>
          <label className="block"><span className="label">{t("leads.fBedrooms")}</span><input name="bedrooms" type="number" defaultValue={p.bedrooms ?? ""} className="input" /></label>
          <label className="block"><span className="label">{t("props.fBathrooms")}</span><input name="bathrooms" type="number" defaultValue={p.bathrooms ?? ""} className="input" /></label>
          <label className="block"><span className="label">{t("props.fOwner")}</span><select name="ownerId" defaultValue={p.ownerId ?? ""} className="input"><option value="">{t("common.notSet")}</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label className="block"><span className="label">{t("props.fLocality")} *</span><input name="locality" required defaultValue={p.locality} className="input" /></label>
          <label className="block"><span className="label">{t("props.fCity")} *</span><input name="city" required defaultValue={p.city} className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("props.fAddress")}</span><input name="address" defaultValue={p.address ?? ""} className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("props.fAmenities")}</span><input name="amenities" defaultValue={p.amenities?.join(", ")} className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("props.fImages")}</span><textarea name="images" defaultValue={p.images?.join("\n")} rows={2} className="input" /></label>
          <label className="block"><span className="label">{t("props.fBrochure")}</span><input name="brochureUrl" type="url" defaultValue={p.brochureUrl ?? ""} className="input" /></label>
          <label className="block"><span className="label">{t("props.fTour")}</span><input name="tourUrl" type="url" defaultValue={p.tourUrl ?? ""} className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("props.fDescription")}</span><textarea name="description" defaultValue={p.description ?? ""} rows={3} className="input" /></label>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full" disabled={busy}>{busy ? t("common.working") : t("common.save")}</button></div>
        </form>
      </Modal>
    </>
  );
}
