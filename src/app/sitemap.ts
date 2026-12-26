import { db } from "@/lib/db";
import { sitemapEntries } from "@/lib/seo";

export const dynamic = "force-dynamic"; // APP_URL and the listings are only known at run time

export default function sitemap() {
  return sitemapEntries((take) =>
    db.property.findMany({
      where: { status: "AVAILABLE", OR: [{ description: null }, { NOT: { description: { startsWith: "Demo listing" } } }] },
      orderBy: { updatedAt: "desc" },
      take,
      select: { id: true, updatedAt: true, organization: { select: { slug: true } } },
    }),
  );
}
