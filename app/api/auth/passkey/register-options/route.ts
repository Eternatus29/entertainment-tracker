import { generateRegistrationOptions } from "@simplewebauthn/server";
import {
  authError,
  authRpId,
  consumeRateLimit,
  getApiAuth,
  getAuthCollections,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  try {
    await readAuthJson(request);
    if (
      !(await consumeRateLimit(
        `passkey-registration:${authResult.user.id}`,
        10,
        60 * 60 * 1000,
      ))
    ) {
      return authError("Too many passkey registration attempts.", 429);
    }

    const { passkeys, challenges } = await getAuthCollections();
    const existing = await passkeys
      .find({ userId: authResult.user.id }, { projection: { transports: 1 } })
      .toArray();
    const options = await generateRegistrationOptions({
      rpName: "Afterglow",
      rpID: authRpId,
      userID: new TextEncoder().encode(authResult.user.id),
      userName: authResult.user.email,
      userDisplayName: authResult.user.email,
      attestationType: "none",
      excludeCredentials: existing.map((credential) => ({
        id: credential._id,
        transports: credential.transports,
      })),
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    });

    await challenges.insertOne({
      _id: options.challenge,
      purpose: "registration",
      userId: authResult.user.id,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    return Response.json({ options });
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
