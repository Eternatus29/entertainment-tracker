"use client";

import { useState } from "react";
import { AlertCircle, LoaderCircle, MailCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { postAuth } from "@/lib/auth-client";

export function MagicLinkVerification() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function completeSignIn() {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setError("This sign-in link is invalid or has expired.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await postAuth("/api/auth/verify", { token });
      window.location.replace("/");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not verify this sign-in link.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="auth-card">
      <div className="eyebrow"><span className="eyebrow-line" /> YOUR PERSONAL LOGBOOK</div>
      <h1>Confirm sign-in<span className="heading-period">.</span></h1>
      <p className="auth-description">
        Confirm below to finish signing in. This extra step helps prevent email
        scanners from consuming your one-time link.
      </p>
      <Button
        className="button-primary auth-submit"
        type="button"
        onClick={() => void completeSignIn()}
        disabled={busy || !token}
      >
        {busy ? <LoaderCircle size={16} className="spin" /> : <MailCheck size={16} />}
        Continue to Afterglow
      </Button>
      {error && (
        <p className="auth-error" role="alert">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      {!token && (
        <p className="auth-config-warning" role="status">
          No sign-in token was provided. Request a new email link.
        </p>
      )}
    </div>
  );
}
