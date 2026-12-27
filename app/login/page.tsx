import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Sign in | Afterglow",
};

export default function LoginPage() {
  return (
    <main className="auth-page">
      <Link className="auth-brand" href="/" aria-label="Afterglow">
        <span className="brand-mark">✳</span>
        afterglow<span className="brand-period">.</span>
      </Link>
      <AuthForm />
    </main>
  );
}
