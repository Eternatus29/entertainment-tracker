import "server-only";

import { MongoClient, type Collection, type WithId } from "mongodb";
import type { MediaInput, MediaItem } from "@/lib/media";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DATABASE ?? "afterglow";

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
}

function getClientPromise(): Promise<MongoClient> {
  if (!globalThis.mongoClientPromise) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    const connectionPromise = client.connect();
    globalThis.mongoClientPromise = connectionPromise;
    void connectionPromise.catch(() => {
      if (globalThis.mongoClientPromise === connectionPromise) {
        globalThis.mongoClientPromise = undefined;
      }
    });
  }

  return globalThis.mongoClientPromise;
}

export type StoredMedia = MediaInput & {
  createdAt: Date;
  updatedAt: Date;
};

export async function getMediaCollection(): Promise<Collection<StoredMedia>> {
  const client = await getClientPromise();
  const collection = client
    .db(databaseName)
    .collection<StoredMedia>("library");

  await collection.createIndex(
    { type: 1, sourceId: 1 },
    {
      name: "unique_catalog_item",
      unique: true,
      partialFilterExpression: { sourceId: { $type: "string" } },
    },
  );

  return collection;
}

export function serializeMedia(item: WithId<StoredMedia>): MediaItem {
  return {
    id: item._id.toHexString(),
    title: item.title,
    type: item.type,
    source: item.source,
    sourceId: item.sourceId,
    coverImage: item.coverImage,
    status: item.status,
    progress: item.progress,
    totalUnits: item.totalUnits,
    score: item.score,
    genres: item.genres,
    favorite: item.favorite ?? false,
    platform: item.platform ?? "",
    playtimeHours: item.playtimeHours ?? 0,
    notes: item.notes ?? "",
    completedAt: item.completedAt ?? null,
    purchases: item.purchases ?? [],
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
