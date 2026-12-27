import { ObjectId } from "mongodb";
import { getApiAuth } from "@/lib/auth";
import { mediaUpdateSchema } from "@/lib/media";
import { getMediaCollection, serializeMedia } from "@/lib/mongodb";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/library/[id]">,
) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { id } = await context.params;

  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Invalid library entry ID." }, { status: 400 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = mediaUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update." },
      { status: 400 },
    );
  }

  try {
    const collection = await getMediaCollection();
    const objectId = new ObjectId(id);
    const existing = await collection.findOne({
      _id: objectId,
      ownerId: authResult.user.id,
    });

    if (!existing) {
      return Response.json({ error: "Library entry not found." }, { status: 404 });
    }

    if (
      existing.type !== "game" &&
      parsed.data.purchases !== undefined &&
      parsed.data.purchases.length > 0
    ) {
      return Response.json(
        { error: "Purchase records can only be added to games." },
        { status: 400 },
      );
    }

    const nextProgress = parsed.data.progress ?? existing.progress;
    const nextTotalUnits =
      parsed.data.totalUnits === undefined
        ? existing.totalUnits
        : parsed.data.totalUnits;

    if (nextTotalUnits !== null && nextProgress > nextTotalUnits) {
      return Response.json(
        { error: "Progress cannot exceed the total." },
        { status: 400 },
      );
    }

    const update = { ...parsed.data };

    if (update.status === "completed" && update.completedAt === undefined) {
      update.completedAt =
        existing.completedAt ?? new Date().toISOString();
    }

    const result = await collection.updateOne(
      { _id: objectId, ownerId: authResult.user.id },
      { $set: { ...update, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      return Response.json({ error: "Library entry not found." }, { status: 404 });
    }

    const item = await collection.findOne({
      _id: objectId,
      ownerId: authResult.user.id,
    });

    if (!item) {
      throw new Error("The updated library entry could not be read back.");
    }

    return Response.json({ item: serializeMedia(item) });
  } catch (error) {
    console.error("Failed to update a library entry:", error);
    return Response.json(
      { error: "Could not update your entry. Check that MongoDB is running." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext<"/api/library/[id]">,
) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { id } = await context.params;

  if (!ObjectId.isValid(id)) {
    return Response.json({ error: "Invalid library entry ID." }, { status: 400 });
  }

  try {
    const collection = await getMediaCollection();
    const result = await collection.deleteOne({
      _id: new ObjectId(id),
      ownerId: authResult.user.id,
    });

    if (result.deletedCount === 0) {
      return Response.json({ error: "Library entry not found." }, { status: 404 });
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Failed to remove a library entry:", error);
    return Response.json(
      { error: "Could not remove your entry. Check that MongoDB is running." },
      { status: 503 },
    );
  }
}
