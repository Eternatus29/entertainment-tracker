import { connection } from "next/server";
import { mediaInputSchema } from "@/lib/media";
import { getMediaCollection, serializeMedia } from "@/lib/mongodb";

export async function GET() {
  await connection();

  try {
    const collection = await getMediaCollection();
    const items = await collection
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();

    return Response.json({ items: items.map(serializeMedia) });
  } catch (error) {
    console.error("Failed to load the library:", error);
    return Response.json(
      { error: "Could not connect to the library database." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = mediaInputSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid library entry." },
      { status: 400 },
    );
  }

  const now = new Date();

  try {
    const collection = await getMediaCollection();
    const result = await collection.insertOne({
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    });
    const item = await collection.findOne({ _id: result.insertedId });

    if (!item) {
      throw new Error("The new library entry could not be read back.");
    }

    return Response.json({ item: serializeMedia(item) }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return Response.json(
        { error: "This catalog entry is already in your library." },
        { status: 409 },
      );
    }

    console.error("Failed to add a library entry:", error);
    return Response.json(
      { error: "Could not save your entry. Check that MongoDB is running." },
      { status: 503 },
    );
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
