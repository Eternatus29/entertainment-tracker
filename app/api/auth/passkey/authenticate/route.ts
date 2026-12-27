import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { z } from "zod";
import {
  authError,
  authOrigin,
  authRpId,
  consumeRateLimit,
  createSession,
  getAuthCollections,
  getClientAddress,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";
import {
  getClientChallenge,
  parseAuthenticationResponse,
} from "@/lib/webauthn";

const requestSchema = z.object({ credential: z.unknown() });

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    const address = getClientAddress(request);
    if (
      !(await consumeRateLimit(
        `passkey-assertion:ip:${address}`,
        30,
        10 * 60 * 1000,
      ))
    ) {
      return authError("Too many sign-in attempts. Try again shortly.", 429);
    }

    const parsed = requestSchema.safeParse(
      await readAuthJson(request, 128 * 1024),
    );
    if (!parsed.success) {
      return authError("Passkey sign-in data is invalid.", 400);
    }

    const credential = parseAuthenticationResponse(parsed.data.credential);
    if (!credential) {
      return authError("Passkey sign-in data is invalid.", 400);
    }

    const challengeValue = getClientChallenge(credential, "webauthn.get");
    if (!challengeValue) {
      return authError("Passkey sign-in challenge is invalid.", 400);
    }

    const { challenges, passkeys, users } = await getAuthCollections();
    const challenge = await challenges.findOneAndDelete({
      _id: challengeValue,
      purpose: "authentication",
      userId: null,
      expiresAt: { $gt: new Date() },
    });
    if (!challenge) {
      return authError("Passkey sign-in challenge expired. Try again.", 400);
    }

    const passkey = await passkeys.findOne({ _id: credential.id });
    if (!passkey) {
      return authError("Could not sign in with that passkey.", 401);
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: credential,
        expectedChallenge: challenge._id,
        expectedOrigin: authOrigin,
        expectedRPID: authRpId,
        credential: {
          id: passkey._id,
          publicKey: Buffer.from(passkey.publicKey, "base64url"),
          counter: passkey.counter,
          transports: passkey.transports,
        },
        requireUserVerification: true,
      });
    } catch (error) {
      console.warn("Passkey sign-in verification failed:", error);
      return authError("Could not sign in with that passkey.", 401);
    }

    if (!verification.verified) {
      return authError("Could not sign in with that passkey.", 401);
    }

    const user = await users.findOne({ _id: passkey.userId });
    if (!user) {
      return authError("Could not sign in with that passkey.", 401);
    }

    await passkeys.updateOne(
      { _id: passkey._id },
      {
        $set: {
          counter: verification.authenticationInfo.newCounter,
          lastUsedAt: new Date(),
        },
      },
    );

    await createSession({
      id: user._id,
      email: user.email,
      emailVerified: true,
    });
    return Response.json({ success: true });
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
