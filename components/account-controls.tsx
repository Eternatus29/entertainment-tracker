"use client";

import { useState } from "react";
import { KeyRound, LoaderCircle, LogOut } from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { Button } from "@/components/ui/button";
import { isRegistrationOptions, postAuth } from "@/lib/auth-client";

export function AccountControls({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function addPasskey() {
    setBusy(true);
    setMessage(null);

    try {
      const optionsResult = await postAuth(
        "/api/auth/passkey/register-options",
        {},
      );
      if (!isRegistrationOptions(optionsResult.options)) {
        throw new Error("The server returned invalid passkey options.");
      }

      const credential = await startRegistration({ optionsJSON: optionsResult.options });
      await postAuth("/api/auth/passkey/register", {
        credential,
        name: "Afterglow passkey",
      });
      setMessage("Passkey added to your account.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not register a passkey.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage(null);

    try {
      await postAuth("/api/auth/sign-out", {});
      window.location.replace("/login");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not sign out.");
      setBusy(false);
    }
  }

  return (
    <div className="sidebar-account">
      <div className="sidebar-profile">
        <div className="profile-avatar" aria-hidden="true">P1</div>
        <div className="profile-copy">
          <span className="profile-name">Your account</span>
          <span className="profile-subtitle" title={email}>{email}</span>
        </div>
      </div>
      <div className="sidebar-auth-actions">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => void addPasskey()}
          disabled={busy}
        >
          {busy ? <LoaderCircle size={13} className="spin" /> : <KeyRound size={13} />}
          Add passkey
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => void signOut()}
          disabled={busy}
        >
          <LogOut size={13} />
          Sign out
        </Button>
      </div>
      {message && <p className="sidebar-auth-message" role="status">{message}</p>}
    </div>
  );
}
