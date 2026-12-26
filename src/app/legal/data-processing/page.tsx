import { LegalPage, legalMetadata } from "../legal-page";
import { dataProcessing } from "../content/data-processing";

export const metadata = legalMetadata(dataProcessing);

export default function Page() {
  return <LegalPage doc={dataProcessing} />;
}
