import { z } from "zod";
import {
  authError,
  consumeMagicLink,
  createSession,
  createVerifiedUser,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";

const requestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    const parsed = requestSchema.safeParse(await readAuthJson(request));
    if (!parsed.success) {
      return authError("This sign-in link is invalid or has expired.", 400);
    }

    const email = await consumeMagicLink(parsed.data.token);
    if (!email) {
      return authError("This sign-in link is invalid or has expired.", 400);
    }

    const user = await createVerifiedUser(email);
    await createSession(user);
    return Response.json({ success: true });
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
