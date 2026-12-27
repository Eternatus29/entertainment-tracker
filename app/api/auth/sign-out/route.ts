import {
  deleteSession,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse } from "@/lib/auth-http";

export async function POST(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    await deleteSession(request);
    return Response.json({ success: true });
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
