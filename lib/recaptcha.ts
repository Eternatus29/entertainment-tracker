import "server-only";

import { authRpId } from "@/lib/auth";

export class RecaptchaError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function verifyRecaptcha(token: string): Promise<void> {
  const secret = process.env.RECAPTCHA_V2_SECRET_KEY;
  if (!secret) {
    throw new RecaptchaError("reCAPTCHA verification is not configured.", 503);
  }

  if (token.length < 1 || token.length > 4096) {
    throw new RecaptchaError("Complete the reCAPTCHA challenge and try again.", 400);
  }

  let response: Response;

  try {
    response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
  } catch (error) {
    console.error("Could not reach the reCAPTCHA verification service:", error);
    throw new RecaptchaError("Could not verify reCAPTCHA. Try again shortly.", 503);
  }

  if (!response.ok) {
    throw new RecaptchaError("Could not verify reCAPTCHA. Try again shortly.", 503);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new RecaptchaError("Could not verify reCAPTCHA. Try again shortly.", 503);
  }

  if (
    typeof result !== "object" ||
    result === null ||
    !("success" in result) ||
    result.success !== true ||
    !("hostname" in result) ||
    result.hostname !== authRpId
  ) {
    throw new RecaptchaError("reCAPTCHA verification failed. Try again.", 400);
  }
}
