import { LegalPage, legalMetadata } from "../legal-page";
import { subProcessors } from "../content/sub-processors";

export const metadata = legalMetadata(subProcessors);

export default function Page() {
  return <LegalPage doc={subProcessors} />;
}
