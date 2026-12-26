import type { LegalDoc } from "./doc";
import { terms } from "./terms";
import { privacy } from "./privacy";
import { dataProcessing } from "./data-processing";
import { acceptableUse } from "./acceptable-use";
import { subProcessors } from "./sub-processors";
import { licences } from "./licences";
import { grievance } from "./grievance";

export const LEGAL_DOCS: LegalDoc[] = [terms, privacy, dataProcessing, acceptableUse, subProcessors, licences, grievance];
