/**
 * The company behind PropPulse. Public facts come from https://www.kineticbay.in.
 * The entity name and support address were given by the company. Other registration details are read
 * from the environment and left out of the pages until they are set. Never invent values here.
 */
const env = (k: string) => process.env[k]?.trim() || null;

export const COMPANY = {
  name: "Kinetic Bay",
  tagline: "Building Machines. Shaping Humans.",
  url: "https://www.kineticbay.in",
  linkedin: "https://linkedin.com/company/kineticbay",
  email: env("COMPANY_EMAIL") ?? "info@kineticbay.in",
  city: "Chennai",
  region: "Tamil Nadu",
  country: "India",
  /** Contracting entity, as stated by the company. */
  legalName: env("COMPANY_LEGAL_NAME") ?? "Kineticbay Tech Solutions",
  registeredAddress: env("COMPANY_ADDRESS"),
  cin: env("COMPANY_CIN"),
  gstin: env("COMPANY_GSTIN"),
  /** Named person for privacy questions and grievances. */
  grievanceOfficer: env("COMPANY_GRIEVANCE_OFFICER"),
  grievanceEmail: env("COMPANY_GRIEVANCE_EMAIL") ?? env("COMPANY_EMAIL") ?? "info@kineticbay.in",
} as const;

export const PRODUCT = { name: "PropPulse", descriptor: "Real-estate CRM" } as const;

/** Changing this asks every signed-in user to accept the documents again. */
export const LEGAL_VERSION = "2026-12-23";

export const LEGAL_LINKS = [
  { href: "/legal/terms", key: "legal.terms" },
  { href: "/legal/privacy", key: "legal.privacy" },
  { href: "/legal/data-processing", key: "legal.dpa" },
  { href: "/legal/acceptable-use", key: "legal.aup" },
  { href: "/legal/sub-processors", key: "legal.subprocessors" },
  { href: "/legal/licences", key: "legal.licences" },
  { href: "/legal/grievance", key: "legal.grievance" },
] as const;
