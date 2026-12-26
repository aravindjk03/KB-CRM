import { LegalPage, legalMetadata } from "../legal-page";
import { terms } from "../content/terms";

export const metadata = legalMetadata(terms);

export default function Page() {
  return <LegalPage doc={terms} />;
}
