import { graph, serializeJsonLd } from "@/lib/seo";

/** Structured data for search engines. serializeJsonLd escapes "<", because listing text is user input. */
export function JsonLd({ nodes }: { nodes: object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(graph(...nodes)) }} />;
}
