import { getApiAuth } from "@/lib/auth";
import { mediaBackupSchema } from "@/lib/media";
import { getMediaCollection } from "@/lib/mongodb";

const maxBackupBytes = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const contentLength = Number(request.headers.get("content-length"));

  if (Number.isFinite(contentLength) && contentLength > maxBackupBytes) {
    return Response.json({ error: "Backup files must be 5 MB or smaller." }, { status: 413 });
  }

  let text: string;

  try {
    text = await request.text();
  } catch {
    return Response.json({ error: "Could not read the backup file." }, { status: 400 });
  }

  if (new TextEncoder().encode(text).byteLength > maxBackupBytes) {
    return Response.json({ error: "Backup files must be 5 MB or smaller." }, { status: 413 });
  }

  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Backup file must contain valid JSON." }, { status: 400 });
  }

  const parsed = mediaBackupSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid backup file." },
      { status: 400 },
    );
  }

  try {
    const collection = await getMediaCollection();
    const existing = await collection
      .find(
        { ownerId: authResult.user.id },
        { projection: { type: 1, source: 1, sourceId: 1, title: 1 } },
      )
      .toArray();
    const keys = new Set(existing.map(getImportKey));
    const documents = parsed.data.items.flatMap((item) => {
      const key = getImportKey(item);

      if (keys.has(key)) {
        return [];
      }

      keys.add(key);
      const { id, createdAt, updatedAt, ...media } = item;
      void id;

      return [
        {
          ...media,
          ownerId: authResult.user.id,
          createdAt: new Date(createdAt),
          updatedAt: new Date(updatedAt),
        },
      ];
    });

    if (documents.length > 0) {
      await collection.insertMany(documents);
    }

    return Response.json({
      imported: documents.length,
      skipped: parsed.data.items.length - documents.length,
    });
  } catch (error) {
    console.error("Failed to import a library backup:", error);
    return Response.json(
      { error: "Could not import your backup. Check that MongoDB is running." },
      { status: 503 },
    );
  }
}

function getImportKey(item: {
  type: string;
  source: string;
  sourceId: string | null;
  title: string;
}) {
  return item.sourceId !== null
    ? `${item.type}:${item.source}:${item.sourceId}`
    : `${item.type}:manual:${item.title.trim().toLocaleLowerCase()}`;
}
