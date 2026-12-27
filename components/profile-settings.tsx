"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  KeyRound,
  LoaderCircle,
  LogOut,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { Button } from "@/components/ui/button";
import { isRecord, isRegistrationOptions, postAuth } from "@/lib/auth-client";
import {
  AVATAR_OPTIONS,
  BACKGROUND_OPTIONS,
  isAvatarId,
  isBackgroundId,
  type ProfilePreferences,
} from "@/lib/profile";

function getError(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === "string"
    ? payload.error
    : fallback;
}

function readPreferences(payload: unknown): ProfilePreferences {
  if (
    !isRecord(payload) ||
    !isRecord(payload.preferences) ||
    !isAvatarId(payload.preferences.avatarId) ||
    !isBackgroundId(payload.preferences.backgroundId)
  ) {
    throw new Error("The server returned invalid profile settings.");
  }

  return {
    avatarId: payload.preferences.avatarId,
    backgroundId: payload.preferences.backgroundId,
  };
}

export function ProfileSettings({ email }: { email: string }) {
  const [preferences, setPreferences] = useState<ProfilePreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/profile", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(getError(payload, "Could not load your profile. Please try again."));
        }
        const loadedPreferences = readPreferences(payload);
        if (active) setPreferences(loadedPreferences);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load your profile.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  async function savePreferences(next: ProfilePreferences) {
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(next),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getError(payload, "Could not save your profile. Please try again."));
      }
      setPreferences(readPreferences(payload));
      setNotice("Your profile look is saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function addPasskey() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const optionsResult = await postAuth("/api/auth/passkey/register-options", {});
      if (!isRegistrationOptions(optionsResult.options)) {
        throw new Error("The server returned invalid passkey options.");
      }

      const credential = await startRegistration({ optionsJSON: optionsResult.options });
      await postAuth("/api/auth/passkey/register", {
        credential,
        name: "Afterglow passkey",
      });
      setNotice("Passkey added to your account.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not register a passkey.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await postAuth("/api/auth/sign-out", {});
      window.location.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
      setBusy(false);
    }
  }

  const selectedAvatar =
    AVATAR_OPTIONS.find((option) => option.id === preferences?.avatarId) ??
    AVATAR_OPTIONS[0];
  const selectedBackground =
    BACKGROUND_OPTIONS.find((option) => option.id === preferences?.backgroundId) ??
    BACKGROUND_OPTIONS[0];

  return (
    <section className="profile-page" aria-labelledby="profile-title">
      <div className="profile-page-heading">
        <div>
          <div className="eyebrow section-eyebrow"><span className="eyebrow-line" /> YOUR PLAYER CARD</div>
          <h1 id="profile-title">Your profile<span className="heading-period">.</span></h1>
          <p>Make your corner of Afterglow feel like yours.</p>
        </div>
        <div className="profile-heading-badge"><Sparkles size={15} /> PERSONAL SPACE</div>
      </div>

      <div className="profile-layout">
        <div className="profile-main-column">
          <article className="profile-preview-card">
            <div
              className="profile-cover"
              style={{ backgroundImage: `url("${selectedBackground.src}")` }}
            >
              <span className="profile-cover-shade" />
              <span className="profile-cover-label">AFTERGLOW · PLAYER PROFILE</span>
            </div>
            <div className="profile-preview-details">
              <div className="profile-preview-avatar">
                <Image
                  src={selectedAvatar.src}
                  alt={`${selectedAvatar.label} avatar`}
                  width={76}
                  height={76}
                />
              </div>
              <div className="profile-preview-copy">
                <h2>Player profile</h2>
                <p title={email}>{email}</p>
              </div>
              <span className="profile-verified"><ShieldCheck size={14} /> VERIFIED</span>
            </div>
          </article>

          <article className="profile-settings-card">
            <div className="profile-card-heading">
              <div>
                <span className="profile-kicker">01 / IDENTITY</span>
                <h2>Choose your avatar</h2>
                <p>Pick the icon that represents your player profile.</p>
              </div>
              {saving && <span className="profile-saving"><LoaderCircle size={14} className="spin" /> Saving</span>}
            </div>
            <div className="avatar-options" role="group" aria-label="Choose an avatar">
              {AVATAR_OPTIONS.map((option) => (
                <button
                  className={`avatar-option${preferences?.avatarId === option.id ? " selected" : ""}`}
                  key={option.id}
                  type="button"
                  aria-pressed={preferences?.avatarId === option.id}
                  disabled={loading || saving}
                  onClick={() => preferences && void savePreferences({ ...preferences, avatarId: option.id })}
                >
                  <Image src={option.src} alt="" width={54} height={54} />
                  <span>{option.label}</span>
                  {preferences?.avatarId === option.id && <Check size={14} className="avatar-selected-check" />}
                </button>
              ))}
            </div>
          </article>

          <article className="profile-settings-card">
            <div className="profile-card-heading">
              <div>
                <span className="profile-kicker">02 / BACKDROP</span>
                <h2>Set your cover image</h2>
                <p>Choose the scene behind your profile card.</p>
              </div>
            </div>
            <div className="cover-options" role="group" aria-label="Choose a cover image">
              {BACKGROUND_OPTIONS.map((option) => (
                <button
                  className={`cover-option${preferences?.backgroundId === option.id ? " selected" : ""}`}
                  key={option.id}
                  type="button"
                  aria-pressed={preferences?.backgroundId === option.id}
                  disabled={loading || saving}
                  onClick={() => preferences && void savePreferences({ ...preferences, backgroundId: option.id })}
                  style={{ backgroundImage: `url("${option.src}")` }}
                >
                  <span className="cover-option-shade" />
                  <span className="cover-option-label">{option.label}</span>
                  {preferences?.backgroundId === option.id && <Check size={15} className="cover-selected-check" />}
                </button>
              ))}
            </div>
          </article>
        </div>

        <aside className="profile-security-card">
          <div className="security-icon"><ShieldCheck size={19} /></div>
          <span className="profile-kicker">ACCOUNT</span>
          <h2>Security & access</h2>
          <p>Your sign-in details stay private. Add a passkey for a faster, secure sign-in on this device.</p>
          <div className="security-account">
            <span className="security-account-label">SIGNED IN AS</span>
            <strong title={email}>{email}</strong>
          </div>
          <Button
            className="profile-security-button"
            variant="outline"
            onClick={() => void addPasskey()}
            disabled={busy}
          >
            {busy ? <LoaderCircle size={15} className="spin" /> : <KeyRound size={15} />}
            Add a passkey
            <ArrowUpRight size={14} className="profile-button-trailing" />
          </Button>
          <Button
            className="profile-signout-button"
            variant="ghost"
            onClick={() => void signOut()}
            disabled={busy}
          >
            <LogOut size={15} />
            Sign out
          </Button>
          {loading && <p className="profile-loading"><LoaderCircle size={14} className="spin" /> Loading your profile…</p>}
        </aside>
      </div>

      {(error || notice) && (
        <p className={`profile-feedback${error ? " profile-feedback-error" : ""}`} role={error ? "alert" : "status"}>
          {error ?? notice}
        </p>
      )}
    </section>
  );
}
