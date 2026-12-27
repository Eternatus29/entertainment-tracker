import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { z } from "zod";
import {
  authError,
  authOrigin,
  authRpId,
  getApiAuth,
  getAuthCollections,
  isDuplicateKeyError,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";
import {
  getClientChallenge,
  parseRegistrationResponse,
} from "@/lib/webauthn";

const requestSchema = z.object({
  credential: z.unknown(),
  name: z.string().trim().min(1).max(80).optional(),
});

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  try {
    const parsed = requestSchema.safeParse(
      await readAuthJson(request, 256 * 1024),
    );
    if (!parsed.success) {
      return authError("Passkey registration data is invalid.", 400);
    }

    const credential = parseRegistrationResponse(parsed.data.credential);
    if (!credential) {
      return authError("Passkey registration data is invalid.", 400);
    }

    const challengeValue = getClientChallenge(credential, "webauthn.create");
    if (!challengeValue) {
      return authError("Passkey registration challenge is invalid.", 400);
    }

    const { challenges, passkeys } = await getAuthCollections();
    const challenge = await challenges.findOneAndDelete({
      _id: challengeValue,
      purpose: "registration",
      userId: authResult.user.id,
      expiresAt: { $gt: new Date() },
    });
    if (!challenge) {
      return authError("Passkey registration challenge expired. Try again.", 400);
    }

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: credential,
        expectedChallenge: challenge._id,
        expectedOrigin: authOrigin,
        expectedRPID: authRpId,
        requireUserVerification: true,
      });
    } catch (error) {
      console.warn("Passkey registration verification failed:", error);
      return authError("Passkey registration could not be verified.", 400);
    }

    if (!verification.verified) {
      return authError("Passkey registration could not be verified.", 400);
    }

    const registration = verification.registrationInfo;
    const publicKey = Buffer.from(registration.credential.publicKey).toString(
      "base64url",
    );

    try {
      await passkeys.insertOne({
        _id: registration.credential.id,
        userId: authResult.user.id,
        publicKey,
        counter: registration.credential.counter,
        transports: registration.credential.transports ?? [],
        name: parsed.data.name ?? "Afterglow passkey",
        deviceType: registration.credentialDeviceType,
        backedUp: registration.credentialBackedUp,
        createdAt: new Date(),
        lastUsedAt: null,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        return authError("This passkey is already registered.", 409);
      }
      throw error;
    }

    return Response.json({ success: true });
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
