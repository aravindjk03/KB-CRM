import { LegalPage, legalMetadata } from "../legal-page";
import { privacy } from "../content/privacy";

export const metadata = legalMetadata(privacy);

export default function Page() {
  return <LegalPage doc={privacy} />;
}
