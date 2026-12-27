"use client";

import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/server";

type JsonRecord = Record<string, unknown>;

export function isRegistrationOptions(
  value: unknown,
): value is PublicKeyCredentialCreationOptionsJSON {
  if (
    !isRecord(value) ||
    typeof value.challenge !== "string" ||
    !isRecord(value.rp) ||
    typeof value.rp.name !== "string" ||
    !isRecord(value.user) ||
    typeof value.user.id !== "string" ||
    typeof value.user.name !== "string" ||
    typeof value.user.displayName !== "string" ||
    !Array.isArray(value.pubKeyCredParams)
  ) {
    return false;
  }

  return value.pubKeyCredParams.every(
    (parameter) =>
      isRecord(parameter) &&
      parameter.type === "public-key" &&
      typeof parameter.alg === "number",
  );
}

export function isAuthenticationOptions(
  value: unknown,
): value is PublicKeyCredentialRequestOptionsJSON {
  if (!isRecord(value) || typeof value.challenge !== "string") return false;

  if (
    value.allowCredentials !== undefined &&
    (!Array.isArray(value.allowCredentials) ||
      !value.allowCredentials.every(
        (credential) =>
          isRecord(credential) &&
          credential.type === "public-key" &&
          typeof credential.id === "string",
      ))
  ) {
    return false;
  }

  return (
    value.userVerification === undefined ||
    value.userVerification === "required" ||
    value.userVerification === "preferred" ||
    value.userVerification === "discouraged"
  );
}

export async function postAuth(
  path: string,
  body: unknown,
): Promise<JsonRecord> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!isRecord(payload)) {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      typeof payload.error === "string"
        ? payload.error
        : "The request could not be completed.",
    );
  }

  return payload;
}

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
