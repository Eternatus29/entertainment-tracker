import "server-only";

import { MongoClient, type Collection, type Db, type WithId } from "mongodb";
import type { MediaInput, MediaItem } from "@/lib/media";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DATABASE ?? "afterglow";

declare global {
  var mongoClient: MongoClient | undefined;
  var mongoClientPromise: Promise<MongoClient> | undefined;
  var mediaIndexPromise: Promise<void> | undefined;
}

function getMongoClient(): MongoClient {
  if (!globalThis.mongoClient) {
    globalThis.mongoClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
  }

  return globalThis.mongoClient;
}

function getClientPromise(): Promise<MongoClient> {
  if (!globalThis.mongoClientPromise) {
    const client = getMongoClient();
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

export async function getMongoDatabase(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(databaseName);
}

export type StoredMedia = MediaInput & {
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
};

export async function getMediaCollection(): Promise<Collection<StoredMedia>> {
  const client = await getClientPromise();
  const collection = client
    .db(databaseName)
    .collection<StoredMedia>("library");

  await ensureMediaIndexes(collection);

  return collection;
}

function ensureMediaIndexes(collection: Collection<StoredMedia>): Promise<void> {
  if (!globalThis.mediaIndexPromise) {
    const indexPromise = (async () => {
      const indexes = await collection.indexes().catch((error: unknown) => {
        if (hasMongoErrorCode(error, 26)) return [];
        throw error;
      });

      if (indexes.some((index) => index.name === "unique_catalog_item")) {
        await collection.dropIndex("unique_catalog_item").catch((error: unknown) => {
          if (!hasMongoErrorCode(error, 26) && !hasMongoErrorCode(error, 27)) {
            throw error;
          }
        });
      }

      await collection.createIndex(
        { ownerId: 1, type: 1, sourceId: 1 },
        {
          name: "unique_owner_catalog_item",
          unique: true,
          partialFilterExpression: { sourceId: { $type: "string" } },
        },
      );
    })();

    globalThis.mediaIndexPromise = indexPromise;
    void indexPromise.catch(() => {
      if (globalThis.mediaIndexPromise === indexPromise) {
        globalThis.mediaIndexPromise = undefined;
      }
    });
  }

  return globalThis.mediaIndexPromise;
}

function hasMongoErrorCode(error: unknown, code: number): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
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
