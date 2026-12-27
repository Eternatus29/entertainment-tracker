import { z } from "zod";
import {
  authError,
  getApiAuth,
  getAuthCollections,
  validateAuthRequest,
} from "@/lib/auth";
import { authRequestErrorResponse, readAuthJson } from "@/lib/auth-http";
import {
  DEFAULT_PROFILE_PREFERENCES,
  isAvatarId,
  isBackgroundId,
} from "@/lib/profile";

const preferencesSchema = z.object({
  avatarId: z.string().refine(isAvatarId),
  backgroundId: z.string().refine(isBackgroundId),
}).strict();

export async function GET(request: Request) {
  try {
    const authResult = await getApiAuth(request);
    if (!authResult.ok) return authResult.response;

    const { users } = await getAuthCollections();
    const user = await users.findOne(
      { _id: authResult.user.id },
      { projection: { avatarId: 1, backgroundId: 1 } },
    );

    if (!user) return authError("Account not found.", 404);
    if (
      (user.avatarId !== undefined && !isAvatarId(user.avatarId)) ||
      (user.backgroundId !== undefined && !isBackgroundId(user.backgroundId))
    ) {
      return authError("Profile settings could not be loaded.", 500);
    }

    return Response.json(
      {
        preferences: {
          avatarId: user.avatarId ?? DEFAULT_PROFILE_PREFERENCES.avatarId,
          backgroundId:
            user.backgroundId ?? DEFAULT_PROFILE_PREFERENCES.backgroundId,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const requestError = validateAuthRequest(request);
  if (requestError) return requestError;

  try {
    const authResult = await getApiAuth(request);
    if (!authResult.ok) return authResult.response;

    const parsed = preferencesSchema.safeParse(await readAuthJson(request));
    if (!parsed.success) {
      return authError("Choose a valid avatar and cover image.", 400);
    }

    const { users } = await getAuthCollections();
    const result = await users.updateOne(
      { _id: authResult.user.id },
      {
        $set: {
          avatarId: parsed.data.avatarId,
          backgroundId: parsed.data.backgroundId,
        },
      },
    );

    if (result.matchedCount !== 1) return authError("Account not found.", 404);

    return Response.json(
      { preferences: parsed.data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return authRequestErrorResponse(error);
  }
}
