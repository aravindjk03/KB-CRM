import { LegalPage, legalMetadata } from "../legal-page";
import { acceptableUse } from "../content/acceptable-use";

export const metadata = legalMetadata(acceptableUse);

export default function Page() {
  return <LegalPage doc={acceptableUse} />;
}
