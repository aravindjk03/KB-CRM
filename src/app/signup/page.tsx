import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "../login/auth-form";

export const metadata = { title: "Start free" };

export default function Signup() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm p-6">
        <Link href="/" className="text-sm font-semibold text-brand">PropPulse</Link>
        <h1 className="mt-2 text-xl font-semibold">Start your free trial</h1>
        <p className="mb-5 text-sm text-muted">14 days, all features, no card required.</p>
        <Suspense><AuthForm mode="signup" /></Suspense>
        <p className="mt-4 text-center text-sm text-muted">Already have an account? <Link href="/login" className="text-brand">Sign in</Link></p>
      </div>
    </div>
  );
}
