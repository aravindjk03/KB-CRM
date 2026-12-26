import { LegalPage, legalMetadata } from "../legal-page";
import { grievance } from "../content/grievance";

export const metadata = legalMetadata(grievance);

export default function Page() {
  return <LegalPage doc={grievance} />;
}
