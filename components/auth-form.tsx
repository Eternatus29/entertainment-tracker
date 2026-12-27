"use client";

import ReCAPTCHA from "react-google-recaptcha";
import { useRef, useState, type FormEvent } from "react";
import { AlertCircle, KeyRound, LoaderCircle, Mail } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAuthenticationOptions, postAuth } from "@/lib/auth-client";

const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY ?? "";

export function AuthForm() {
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const [email, setEmail] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = takeCaptchaToken();
    if (!token) return;

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const result = await postAuth("/api/auth/magic-link", {
        email: email.trim(),
        captchaToken: token,
      });
      setNotice(
        typeof result.message === "string"
          ? result.message
          : "If the address is valid, a sign-in link will arrive shortly.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send your sign-in link.");
    } finally {
      resetCaptcha();
      setBusy(false);
    }
  }

  async function signInWithPasskey() {
    const token = takeCaptchaToken();
    if (!token) return;

    setBusy(true);
    setError(null);

    try {
      const optionsResult = await postAuth(
        "/api/auth/passkey/authentication-options",
        { captchaToken: token },
      );
      if (!isAuthenticationOptions(optionsResult.options)) {
        throw new Error("The server returned invalid passkey options.");
      }

      const credential = await startAuthentication({ optionsJSON: optionsResult.options });
      await postAuth("/api/auth/passkey/authenticate", { credential });
      window.location.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in with your passkey.");
    } finally {
      resetCaptcha();
      setBusy(false);
    }
  }

  function takeCaptchaToken(): string | null {
    setError(null);

    if (!recaptchaSiteKey) {
      setError("Google reCAPTCHA is not configured. Add the site key to the environment.");
      return null;
    }

    const token = captchaToken ?? recaptchaRef.current?.getValue() ?? null;
    if (!token) {
      setError("Complete the reCAPTCHA challenge before continuing.");
      return null;
    }

    return token;
  }

  function resetCaptcha() {
    recaptchaRef.current?.reset();
    setCaptchaToken(null);
  }

  return (
    <div className="auth-card">
      <div className="eyebrow"><span className="eyebrow-line" /> YOUR PERSONAL LOGBOOK</div>
      <h1>Welcome back<span className="heading-period">.</span></h1>
      <p className="auth-description">
        Sign in with a one-time email link or a passkey. New accounts are verified by email.
      </p>

      <form className="auth-email-form" onSubmit={(event) => void sendMagicLink(event)}>
        <label htmlFor="auth-email">Email address</label>
        <div className="auth-input-wrap">
          <Mail size={17} aria-hidden="true" />
          <Input
            id="auth-email"
            autoComplete="email webauthn"
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            disabled={busy}
          />
        </div>
        <Button className="button-primary auth-submit" type="submit" disabled={busy || !captchaToken}>
          {busy ? <LoaderCircle size={16} className="spin" /> : <Mail size={16} />}
          Email me a sign-in link
        </Button>
      </form>

      <div className="auth-divider"><span /> <span>OR USE A PASSKEY</span> <span /></div>
      <Button
        className="button-dark auth-passkey"
        type="button"
        onClick={() => void signInWithPasskey()}
        disabled={busy || !captchaToken}
      >
        {busy ? <LoaderCircle size={16} className="spin" /> : <KeyRound size={16} />}
        Sign in with a passkey
      </Button>

      {recaptchaSiteKey ? (
        <div className="auth-captcha">
          <ReCAPTCHA
            ref={recaptchaRef}
            sitekey={recaptchaSiteKey}
            onChange={(token) => setCaptchaToken(token)}
            onExpired={() => setCaptchaToken(null)}
            onErrored={() => {
              setCaptchaToken(null);
              setError("The reCAPTCHA challenge could not load. Check your connection and try again.");
            }}
          />
        </div>
      ) : (
        <p className="auth-config-warning" role="status">
          Google reCAPTCHA is not configured yet. Add its site key and secret to the environment.
        </p>
      )}

      {notice && <p className="auth-notice" role="status">{notice}</p>}
      {error && (
        <p className="auth-error" role="alert">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      <p className="auth-footnote">Magic links are single-use and expire after five minutes.</p>
    </div>
  );
}
