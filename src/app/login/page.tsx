import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";

export const metadata = { title: "Sign in" };

export default function Login() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm p-6">
        <Link href="/" className="text-sm font-semibold text-brand">PropPulse</Link>
        <h1 className="mb-5 mt-2 text-xl font-semibold">Sign in</h1>
        <Suspense><AuthForm mode="login" /></Suspense>
        <p className="mt-4 text-center text-sm text-muted">New agency? <Link href="/signup" className="text-brand">Start free</Link></p>
      </div>
    </div>
  );
}
