import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MagicLinkVerification } from "@/components/magic-link-verification";

export const metadata: Metadata = {
  title: "Confirm sign-in | Afterglow",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function VerifyMagicLinkPage() {
  return (
    <main className="auth-page">
      <Link className="auth-brand" href="/" aria-label="Afterglow">
        <span className="brand-mark">✳</span>
        afterglow<span className="brand-period">.</span>
      </Link>
      <Suspense fallback={<div className="auth-card">Loading sign-in…</div>}>
        <MagicLinkVerification />
      </Suspense>
    </main>
  );
}
