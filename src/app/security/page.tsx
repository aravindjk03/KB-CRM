import Link from "next/link";
import { KeyRound, Lock, ShieldCheck, Gauge, Globe, FileCheck2, Fingerprint, Server } from "lucide-react";

export const metadata = { title: "Security" };

const ITEMS = [
  [Lock, "Encryption", "TLS in transit with HSTS; tenant credentials encrypted at rest with AES-256-GCM; API keys stored as SHA-256 hashes."],
  [Fingerprint, "Authentication", "httpOnly session cookies, brute-force lockout, rate-limited signup, timing-safe login, role-based access (Owner, Admin, Manager, Agent, Telecaller)."],
  [Server, "Tenant isolation", "Every record is scoped to its agency. Phone numbers can only be claimed after verification in the agency's own Twilio account."],
  [Gauge, "Abuse prevention", "Database-backed rate limits per IP, per phone number and per agency stop call-bombing and toll fraud from public forms."],
  [Globe, "Web protections", "CSP frame-ancestors, X-Frame-Options, nosniff, strict Referrer- and Permissions-Policy, CSRF origin checks, http(s)-only URL validation."],
  [KeyRound, "Signed webhooks", "Inbound Twilio, Stripe and Meta webhooks are signature-verified; outgoing webhooks are HMAC-signed and SSRF-guarded."],
  [FileCheck2, "Compliance", "Consent capture, STOP/unsubscribe keywords, quiet hours, do-not-contact flags and a full activity audit trail."],
  [ShieldCheck, "Tested", "Every route reviewed and attack-tested; 13 findings fixed and re-verified. See SECURITY.md in the source for the full report."],
] as const;

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="bg-gradient-to-br from-orange-600 via-orange-700 to-orange-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <Link href="/" className="text-sm text-white/85 hover:text-white">← PropPulse</Link>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight">Security at PropPulse</h1>
          <p className="mt-3 max-w-2xl text-white/90">Your customers trust you with their phone numbers and their biggest purchase. Here&apos;s how we protect that data.</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-12 sm:grid-cols-2">
        {ITEMS.map(([Icon, title, body]) => (
          <div key={title} className="card p-6">
            <Icon className="h-6 w-6 text-brand" strokeWidth={1.6} />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1.5 text-sm text-muted">{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
