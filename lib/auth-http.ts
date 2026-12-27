export class AuthRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function readAuthJson(
  request: Request,
  maxBytes = 16 * 1024,
): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length"));

  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new AuthRequestError("Request body is too large.", 413);
  }

  let text: string;

  try {
    text = await request.text();
  } catch {
    throw new AuthRequestError("Could not read the request body.", 400);
  }

  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new AuthRequestError("Request body is too large.", 413);
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AuthRequestError("Request body must be valid JSON.", 400);
  }
}

export function authRequestErrorResponse(error: unknown): Response {
  if (error instanceof AuthRequestError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  console.error("Authentication request failed:", error);
  return Response.json(
    { error: "Could not complete the authentication request. Try again shortly." },
    { status: 503 },
  );
}
