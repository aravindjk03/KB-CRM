import type { Metadata, MetadataRoute } from "next";
import { COMPANY, LEGAL_LINKS, PRODUCT } from "./company";
import { appUrl } from "./settings";

/**
 * Everything here reads APP_URL when it is called, never at import: the Docker image is built without
 * runtime environment, so a value captured at build time would be wrong in production.
 */

/** Paths that are private, or that carry a token or customer data. Search engines are told not to fetch them. */
// "/app$" and "/app/" rather than "/app", which would also match /apple-icon.png
export const PRIVATE_PATHS = ["/app$", "/app/", "/api/", "/portal/", "/v/", "/r/", "/t/"];

const MAX_LISTINGS = 5000;

/** undefined (Next's own fallback) when APP_URL is not a valid address: a typo there must not take every page down. */
export function siteBase(): URL | undefined {
  try {
    return new URL(appUrl());
  } catch {
    return undefined;
  }
}

const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: `${PRODUCT.name}, a product of ${COMPANY.name}` };

/** Title, description, canonical address and sharing cards for one public page of the product site. */
export function pageMeta({ title, description, path, absolute }: { title: string; description: string; path: string; absolute?: boolean }): Metadata {
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: PRODUCT.name, url: path, title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

/** Sharing cards and canonical address for an agency's own page: the agency's name and photo, not ours. */
export function agencyMeta({ org, title, description, path, images }: { org: string; title: string; description: string; path: string; images: string[] }): Metadata {
  const full = title === org ? org : `${title} | ${org}`;
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: org, url: path, title: full, description, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title: full, description, images },
  };
}

/**
 * JSON for a <script type="application/ld+json">. Listing titles and descriptions are typed by users, so
 * "<" must never reach the page as is: "</script>" inside a title would otherwise run as HTML.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

const ORG_ID = `${COMPANY.url}/#organization`;

export function organizationLd() {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: COMPANY.name,
    legalName: COMPANY.legalName,
    url: COMPANY.url,
    logo: appUrl("/brand/kineticbay-mark.png"),
    email: COMPANY.email,
    address: { "@type": "PostalAddress", addressLocality: COMPANY.city, addressRegion: COMPANY.region, addressCountry: "IN" },
    sameAs: [COMPANY.linkedin],
  };
}

export function softwareLd(description: string, plans: { name: string; price: number; currency: string }[]) {
  return {
    "@type": "SoftwareApplication",
    "@id": appUrl("/#software"),
    name: PRODUCT.name,
    description,
    url: appUrl("/"),
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Real-estate CRM",
    operatingSystem: "Web browser",
    inLanguage: ["en", "hi", "ta"],
    publisher: { "@id": ORG_ID },
    ...(plans.length && {
      offers: plans.map((p) => ({ "@type": "Offer", name: p.name, price: p.price, priceCurrency: p.currency, url: appUrl("/#pricing") })),
    }),
  };
}

export function faqLd(items: { q: string; a: string }[]) {
  return { "@type": "FAQPage", mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return { "@type": "BreadcrumbList", itemListElement: items.map((i, n) => ({ "@type": "ListItem", position: n + 1, name: i.name, item: appUrl(i.path) })) };
}

type ListingAgency = { name: string; slug: string; logoUrl: string | null; currency: string };
type Listing = {
  id: string; title: string; description: string | null; listingType: string; propertyType: string; status: string; price: number;
  areaSqft: number | null; bedrooms: number | null; bathrooms: number | null; locality: string; city: string; images: string[]; amenities: string[]; createdAt: Date; updatedAt: Date;
};

export function agencyLd(org: ListingAgency) {
  return { "@type": "RealEstateAgent", name: org.name, url: appUrl(`/p/${org.slug}`), ...(org.logoUrl && { image: org.logoUrl }) };
}

const HOME_TYPES: Record<string, string> = { apartment: "Apartment", flat: "Apartment", villa: "House", house: "House", "independent house": "House" };

export function listingLd(org: ListingAgency, p: Listing) {
  const home = HOME_TYPES[p.propertyType.toLowerCase()];
  const url = appUrl(`/p/${org.slug}/${p.id}`);
  return {
    "@type": "RealEstateListing",
    "@id": url,
    url,
    name: p.title,
    ...(p.description && { description: p.description }),
    ...(p.images.length && { image: p.images }),
    datePosted: p.createdAt.toISOString(),
    dateModified: p.updatedAt.toISOString(),
    about: {
      "@type": home ?? "Place",
      name: p.title,
      address: { "@type": "PostalAddress", streetAddress: p.locality, addressLocality: p.city },
      ...(p.amenities.length && { amenityFeature: p.amenities.map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })) }),
      // these properties exist only on schema.org's Accommodation types
      ...(home && p.bedrooms != null && { numberOfBedrooms: p.bedrooms }),
      ...(home && p.bathrooms != null && { numberOfBathroomsTotal: p.bathrooms }),
      ...(home && p.areaSqft != null && { floorSize: { "@type": "QuantitativeValue", value: p.areaSqft, unitCode: "FTK" } }),
    },
    offers: {
      "@type": "Offer",
      price: p.price,
      priceCurrency: org.currency,
      businessFunction: p.listingType === "RENT" ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell",
      availability: p.status === "AVAILABLE" ? "https://schema.org/InStock" : p.status === "ON_HOLD" ? "https://schema.org/LimitedAvailability" : "https://schema.org/SoldOut",
      ...(p.listingType === "RENT" && { priceSpecification: { "@type": "UnitPriceSpecification", price: p.price, priceCurrency: org.currency, unitCode: "MON" } }),
      seller: agencyLd(org),
    },
  };
}

export const graph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });

export function robotsRules(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS }, sitemap: appUrl("/sitemap.xml") };
}

export type SitemapListing = { id: string; updatedAt: Date; organization: { slug: string } };

/** `loadListings` is passed in so that a database outage costs only the listing pages, never the whole sitemap. */
export async function sitemapEntries(loadListings: (take: number) => Promise<SitemapListing[]>): Promise<MetadataRoute.Sitemap> {
  const pages = ["/", "/security", "/docs", "/signup", "/legal", ...LEGAL_LINKS.map((l) => l.href)].map((p) => ({ url: appUrl(p) }));
  let listings: SitemapListing[] = [];
  try {
    listings = await loadListings(MAX_LISTINGS);
  } catch (e) {
    console.error("[sitemap] listing pages left out, database not reachable", e);
  }
  // newest first, so the first row seen for an agency carries its latest change
  const agencies = new Map<string, Date>();
  for (const l of listings) if (!agencies.has(l.organization.slug)) agencies.set(l.organization.slug, l.updatedAt);
  return [
    ...pages,
    ...[...agencies].map(([slug, lastModified]) => ({ url: appUrl(`/p/${encodeURIComponent(slug)}`), lastModified })),
    ...listings.map((l) => ({ url: appUrl(`/p/${encodeURIComponent(l.organization.slug)}/${l.id}`), lastModified: l.updatedAt })),
  ];
}
