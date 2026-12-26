import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPANY, LEGAL_LINKS } from "@/lib/company";
import { agencyMeta, faqLd, graph, listingLd, organizationLd, pageMeta, robotsRules, serializeJsonLd, siteBase, sitemapEntries, softwareLd } from "@/lib/seo";

const before = process.env.APP_URL;
beforeEach(() => { process.env.APP_URL = "https://crm.example.com/"; });
afterEach(() => { if (before === undefined) delete process.env.APP_URL; else process.env.APP_URL = before; });

const org = { name: "Sample Realty", slug: "sample-realty", logoUrl: null, currency: "INR" };
const listing = {
  id: "p1", title: "2BHK", description: null as string | null, listingType: "SALE", propertyType: "apartment", status: "AVAILABLE", price: 7800000, areaSqft: 1150, bedrooms: 2, bathrooms: 2,
  locality: "Perungudi", city: "Chennai", images: [] as string[], amenities: [] as string[], createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-02-01"),
};

describe("structured data", () => {
  it("cannot be broken out of by listing text", () => {
    const evil = `</script><script>alert(1)</script><!-- & \u2028`;
    const out = serializeJsonLd(graph(listingLd({ ...org, name: evil }, { ...listing, title: evil, description: evil, amenities: [evil] })));
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)["@graph"][0].name).toBe(evil); // still the same text once parsed
  });

  it("describes a sale, a rental and a sold home correctly", () => {
    const sale = listingLd(org, listing);
    expect(sale).toMatchObject({ "@type": "RealEstateListing", url: "https://crm.example.com/p/sample-realty/p1", about: { "@type": "Apartment", numberOfBedrooms: 2 }, offers: { price: 7800000, priceCurrency: "INR", availability: "https://schema.org/InStock" } });
    expect(listingLd(org, { ...listing, listingType: "RENT" }).offers).toMatchObject({ priceSpecification: { unitCode: "MON" } });
    expect(listingLd(org, { ...listing, status: "SOLD" }).offers.availability).toBe("https://schema.org/SoldOut");
    // a plot is a Place, which has no bedrooms in schema.org
    expect(listingLd(org, { ...listing, propertyType: "plot" }).about).not.toHaveProperty("numberOfBedrooms");
  });

  it("names the company and claims no ratings", () => {
    expect(organizationLd()).toMatchObject({ name: "Kinetic Bay", legalName: COMPANY.legalName, email: COMPANY.email });
    const app = softwareLd("CRM", []);
    expect(app).not.toHaveProperty("aggregateRating");
    expect(app).not.toHaveProperty("offers");
    expect(faqLd([{ q: "Q", a: "A" }]).mainEntity).toHaveLength(1);
  });
});

describe("addresses", () => {
  it("follow APP_URL at call time, and a broken value does not throw", () => {
    expect(robotsRules().sitemap).toBe("https://crm.example.com/sitemap.xml");
    process.env.APP_URL = "https://other.example";
    expect(robotsRules().sitemap).toBe("https://other.example/sitemap.xml");
    expect(siteBase()?.href).toBe("https://other.example/");
    process.env.APP_URL = "not a url";
    expect(siteBase()).toBeUndefined();
  });

  it("give every page a canonical path and a sharing image", () => {
    expect(pageMeta({ title: "Docs", description: "d", path: "/docs" })).toMatchObject({ alternates: { canonical: "/docs" }, openGraph: { url: "/docs" }, twitter: { card: "summary_large_image" } });
    // an agency page carries the agency's name, not ours
    expect(JSON.stringify(agencyMeta({ org: "Sample Realty", title: "2BHK", description: "d", path: "/p/x", images: [] }))).not.toContain("PropPulse");
  });
});

describe("robots", () => {
  const disallow = robotsRules().rules as { allow: string; disallow: string[] };
  // the matching rule from robots.txt: prefix, with $ for the end of the path
  const blocked = (path: string) => disallow.disallow.some((d) => (d.endsWith("$") ? path === d.slice(0, -1) : path.startsWith(d)));
  it("blocks the CRM, the API and token pages", () => {
    for (const p of ["/app", "/app/leads", "/api/v1/leads", "/portal/owner/abc", "/v/1", "/r/x", "/t/x"]) expect(blocked(p), p).toBe(true);
  });
  it("leaves public pages and icons open", () => {
    for (const p of ["/", "/docs", "/security", "/signup", "/p/sample-realty", "/legal/terms", "/apple-icon.png", "/opengraph-image", "/privacy/sample-realty"]) expect(blocked(p), p).toBe(false);
  });
});

describe("sitemap", () => {
  it("lists public and legal pages, agencies once and their listings with dates", async () => {
    const newer = new Date("2026-03-02"), older = new Date("2026-03-01");
    const load = vi.fn(async () => [
      { id: "b", updatedAt: newer, organization: { slug: "sample-realty" } },
      { id: "a", updatedAt: older, organization: { slug: "sample-realty" } },
    ]);
    const map = await sitemapEntries(load);
    const urls = map.map((e) => e.url);
    for (const l of LEGAL_LINKS) expect(urls).toContain(`https://crm.example.com${l.href}`);
    expect(urls).toEqual(expect.arrayContaining(["https://crm.example.com/", "https://crm.example.com/legal", "https://crm.example.com/p/sample-realty/a"]));
    expect(map.filter((e) => e.url === "https://crm.example.com/p/sample-realty")).toEqual([{ url: "https://crm.example.com/p/sample-realty", lastModified: newer }]);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.some((u) => /\/(app|api|login|portal)(\/|$)/.test(new URL(u).pathname))).toBe(false);
    expect(load).toHaveBeenCalledWith(5000);
  });

  it("still lists the fixed pages when the database is down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const map = await sitemapEntries(async () => { throw new Error("down"); });
    expect(map.length).toBe(5 + LEGAL_LINKS.length);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
