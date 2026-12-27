import { z } from "zod";
import {
  authError,
  consumeRateLimit,
  createOpaqueToken,
  getAuthCollections,
  getClientAddress,
  hashToken,
  normalizeEmail,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";
import { sendMagicLink } from "@/lib/auth-mailer";
import { RecaptchaError, verifyRecaptcha } from "@/lib/recaptcha";

const requestSchema = z.object({
  email: z.string().email().max(254),
  captchaToken: z.string().min(1).max(4096),
});

const rateLimitWindow = 5 * 60 * 1000;

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    const body = await readAuthJson(request);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return authError(
        parsed.error.issues[0]?.message ?? "Invalid sign-in request.",
        400,
      );
    }

    const address = getClientAddress(request);
    if (
      !(await consumeRateLimit(`magic-link:ip:${address}`, 20, rateLimitWindow))
    ) {
      return authError("Too many sign-in requests. Try again shortly.", 429);
    }

    await verifyRecaptcha(parsed.data.captchaToken);

    const email = normalizeEmail(parsed.data.email);
    const { magicLinks } = await getAuthCollections();
    const emailAllowed = await consumeRateLimit(
      `magic-link:email:${email}`,
      3,
      rateLimitWindow,
    );

    if (emailAllowed) {
      const token = createOpaqueToken();
      const createdAt = new Date();
      const tokenHash = hashToken(token);
      await magicLinks.deleteMany({ email });
      await magicLinks.insertOne({
        _id: tokenHash,
        email,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + 5 * 60 * 1000),
      });

      try {
        await sendMagicLink(email, token);
      } catch (error) {
        await magicLinks.deleteOne({ _id: tokenHash });
        throw error;
      }
    }

    return Response.json({
      message: "If the address is valid, a sign-in link will arrive shortly.",
    });
  } catch (error) {
    if (error instanceof RecaptchaError) {
      return authError(error.message, error.status);
    }
    return authRequestErrorResponse(error);
  }
}
