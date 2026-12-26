import { LegalPage, LegalTable, legalMetadata } from "../legal-page";
import { licences } from "../content/licences";
import packages from "./packages.json";

export const metadata = legalMetadata(licences);

export default function Page() {
  return (
    <LegalPage doc={licences}>
      <section aria-labelledby="package-list">
        <h2 id="package-list" className="scroll-mt-20 text-xl font-semibold tracking-tight">Package list ({packages.length})</h2>
        <LegalTable
          caption="Open-source packages"
          head={["Package", "Version", "Licence"]}
          rows={packages.map((p) => [
            <a key="n" href={`https://www.npmjs.com/package/${p.name}/v/${p.version}`} rel="noopener" className="break-words underline underline-offset-2 md:whitespace-nowrap">{p.name}</a>,
            p.version,
            `${p.licence}${"optional" in p ? " (one platform)" : ""}`,
          ])}
        />
      </section>
    </LegalPage>
  );
}
