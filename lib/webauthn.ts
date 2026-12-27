import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";

type JsonRecord = Record<string, unknown>;

const base64UrlPattern = /^[A-Za-z0-9_-]+$/;
const webAuthnChallengePattern = /^[A-Za-z0-9_-]{43}$/;
const allowedTransports = new Set([
  "ble",
  "cable",
  "hybrid",
  "internal",
  "nfc",
  "smart-card",
  "usb",
]);

export function parseRegistrationResponse(
  value: unknown,
): RegistrationResponseJSON | null {
  return isRegistrationResponse(value) ? value : null;
}

function isRegistrationResponse(
  value: unknown,
): value is RegistrationResponseJSON {
  if (!isRecord(value) || !isBase64Url(value.id) || !isBase64Url(value.rawId)) {
    return false;
  }

  if (
    value.type !== "public-key" ||
    !isRecord(value.response) ||
    !isRecord(value.clientExtensionResults)
  ) {
    return false;
  }
  if (
    !isBase64Url(value.response.clientDataJSON) ||
    !isBase64Url(value.response.attestationObject)
  ) {
    return false;
  }

  if (
    value.response.transports !== undefined &&
    (!Array.isArray(value.response.transports) ||
      !value.response.transports.every(
        (transport) =>
          typeof transport === "string" && allowedTransports.has(transport),
      ))
  ) {
    return false;
  }

  return true;
}

export function parseAuthenticationResponse(
  value: unknown,
): AuthenticationResponseJSON | null {
  return isAuthenticationResponse(value) ? value : null;
}

function isAuthenticationResponse(
  value: unknown,
): value is AuthenticationResponseJSON {
  if (!isRecord(value) || !isBase64Url(value.id) || !isBase64Url(value.rawId)) {
    return false;
  }

  if (
    value.type !== "public-key" ||
    !isRecord(value.response) ||
    !isRecord(value.clientExtensionResults)
  ) {
    return false;
  }
  if (
    !isBase64Url(value.response.clientDataJSON) ||
    !isBase64Url(value.response.authenticatorData) ||
    !isBase64Url(value.response.signature) ||
    (value.response.userHandle !== undefined &&
      value.response.userHandle !== null &&
      !isBase64Url(value.response.userHandle))
  ) {
    return false;
  }

  return true;
}

export function getClientChallenge(
  credential: RegistrationResponseJSON | AuthenticationResponseJSON,
  expectedType: "webauthn.create" | "webauthn.get",
): string | null {
  const clientDataJSON = credential.response.clientDataJSON;
  if (clientDataJSON.length > 16_384 || !isBase64Url(clientDataJSON)) return null;

  let clientData: unknown;
  try {
    clientData = JSON.parse(
      Buffer.from(clientDataJSON, "base64url").toString("utf8"),
    ) as unknown;
  } catch {
    return null;
  }

  if (
    !isRecord(clientData) ||
    clientData.type !== expectedType ||
    typeof clientData.challenge !== "string" ||
    !webAuthnChallengePattern.test(clientData.challenge)
  ) {
    return null;
  }

  return clientData.challenge;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBase64Url(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 131_072 &&
    base64UrlPattern.test(value)
  );
}
