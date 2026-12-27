import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { z } from "zod";
import {
  authError,
  authRpId,
  consumeRateLimit,
  getAuthCollections,
  getClientAddress,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";
import { RecaptchaError, verifyRecaptcha } from "@/lib/recaptcha";

const requestSchema = z.object({
  captchaToken: z.string().min(1).max(4096),
});

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    const address = getClientAddress(request);
    if (
      !(await consumeRateLimit(
        `passkey-authentication:ip:${address}`,
        20,
        10 * 60 * 1000,
      ))
    ) {
      return authError("Too many sign-in attempts. Try again shortly.", 429);
    }

    const parsed = requestSchema.safeParse(await readAuthJson(request));
    if (!parsed.success) {
      return authError("Complete the reCAPTCHA challenge and try again.", 400);
    }
    await verifyRecaptcha(parsed.data.captchaToken);

    const options = await generateAuthenticationOptions({
      rpID: authRpId,
      userVerification: "required",
      timeout: 60_000,
    });
    const { challenges } = await getAuthCollections();
    await challenges.insertOne({
      _id: options.challenge,
      purpose: "authentication",
      userId: null,
      expiresAt: new Date(Date.now() + 2 * 60 * 1000),
    });

    return Response.json({ options });
  } catch (error) {
    if (error instanceof RecaptchaError) {
      return authError(error.message, error.status);
    }
    return authRequestErrorResponse(error);
  }
}
