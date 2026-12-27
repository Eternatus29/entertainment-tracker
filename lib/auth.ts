import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import type { Collection, Db } from "mongodb";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getMediaCollection, getMongoDatabase } from "@/lib/mongodb";

const sessionCookieName = "afterglow_session";
const sessionLifetimeSeconds = 30 * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const configuredOrigin = new URL(process.env.APP_ORIGIN ?? "http://localhost:3000");

if (
  !["http:", "https:"].includes(configuredOrigin.protocol) ||
  configuredOrigin.pathname !== "/" ||
  configuredOrigin.search ||
  configuredOrigin.hash
) {
  throw new Error("APP_ORIGIN must be a canonical HTTP or HTTPS origin.");
}

export const authOrigin = configuredOrigin.origin;
export const authRpId = configuredOrigin.hostname;

export type AuthUser = {
  id: string;
  email: string;
  emailVerified: true;
};

export type UserRecord = {
  _id: string;
  email: string;
  emailVerifiedAt: Date;
  createdAt: Date;
  avatarId?: string;
  backgroundId?: string;
};

export type SessionRecord = {
  _id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
};

export type MagicLinkRecord = {
  _id: string;
  email: string;
  createdAt: Date;
  expiresAt: Date;
};

export type PasskeyRecord = {
  _id: string;
  userId: string;
  publicKey: string;
  counter: number;
  transports: AuthenticatorTransportFuture[];
  name: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
};

export type ChallengeRecord = {
  _id: string;
  purpose: "registration" | "authentication";
  userId: string | null;
  expiresAt: Date;
};

type RateLimitRecord = {
  _id: string;
  count: number;
  expiresAt: Date;
};

export type AuthCollections = {
  users: Collection<UserRecord>;
  sessions: Collection<SessionRecord>;
  magicLinks: Collection<MagicLinkRecord>;
  passkeys: Collection<PasskeyRecord>;
  challenges: Collection<ChallengeRecord>;
  rateLimits: Collection<RateLimitRecord>;
};

declare global {
  var authIndexPromise: Promise<void> | undefined;
}

export async function getAuthCollections(): Promise<AuthCollections> {
  const db = await getMongoDatabase();
  await ensureAuthIndexes(db);

  return {
    users: db.collection<UserRecord>("auth_users"),
    sessions: db.collection<SessionRecord>("auth_sessions"),
    magicLinks: db.collection<MagicLinkRecord>("auth_magic_links"),
    passkeys: db.collection<PasskeyRecord>("auth_passkeys"),
    challenges: db.collection<ChallengeRecord>("auth_challenges"),
    rateLimits: db.collection<RateLimitRecord>("auth_rate_limits"),
  };
}

async function ensureAuthIndexes(db: Db): Promise<void> {
  if (!globalThis.authIndexPromise) {
    const indexPromise = Promise.all([
      db.collection<UserRecord>("auth_users").createIndex(
        { email: 1 },
        { name: "auth_unique_email", unique: true },
      ),
      db.collection<SessionRecord>("auth_sessions").createIndex(
        { expiresAt: 1 },
        { name: "auth_sessions_expiry", expireAfterSeconds: 0 },
      ),
      db.collection<MagicLinkRecord>("auth_magic_links").createIndex(
        { expiresAt: 1 },
        { name: "auth_magic_links_expiry", expireAfterSeconds: 0 },
      ),
      db.collection<ChallengeRecord>("auth_challenges").createIndex(
        { expiresAt: 1 },
        { name: "auth_challenges_expiry", expireAfterSeconds: 0 },
      ),
      db.collection<RateLimitRecord>("auth_rate_limits").createIndex(
        { expiresAt: 1 },
        { name: "auth_rate_limits_expiry", expireAfterSeconds: 0 },
      ),
    ]).then(() => undefined);

    globalThis.authIndexPromise = indexPromise;
    void indexPromise.catch(() => {
      if (globalThis.authIndexPromise === indexPromise) {
        globalThis.authIndexPromise = undefined;
      }
    });
  }

  await globalThis.authIndexPromise;
}

export function createOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLocaleLowerCase("en-US");
}

export function isOpaqueToken(token: string): boolean {
  return tokenPattern.test(token);
}

export function getClientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMilliseconds: number,
): Promise<boolean> {
  const now = Date.now();
  const windowStart = Math.floor(now / windowMilliseconds) * windowMilliseconds;
  const id = hashToken(`${key}:${windowStart}`);
  const { rateLimits } = await getAuthCollections();
  const record = await rateLimits.findOneAndUpdate(
    { _id: id },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date(windowStart + 2 * windowMilliseconds) },
    },
    { upsert: true, returnDocument: "after", includeResultMetadata: false },
  );

  return (record?.count ?? limit + 1) <= limit;
}

export async function createVerifiedUser(email: string): Promise<AuthUser> {
  const { users } = await getAuthCollections();
  const normalizedEmail = normalizeEmail(email);
  let user = await users.findOne({ email: normalizedEmail });

  if (!user) {
    const newUser: UserRecord = {
      _id: randomUUID(),
      email: normalizedEmail,
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    };

    try {
      await users.insertOne(newUser);
      user = newUser;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      user = await users.findOne({ email: normalizedEmail });
      if (!user) throw error;
    }
  }

  return toAuthUser(user);
}

export async function consumeMagicLink(token: string): Promise<string | null> {
  if (!isOpaqueToken(token)) return null;

  const { magicLinks } = await getAuthCollections();
  const record = await magicLinks.findOneAndDelete({
    _id: hashToken(token),
    expiresAt: { $gt: new Date() },
  });

  return record?.email ?? null;
}

export async function createSession(user: AuthUser): Promise<void> {
  const token = createOpaqueToken();
  const createdAt = new Date();
  const expiresAt = new Date(
    createdAt.getTime() + sessionLifetimeSeconds * 1000,
  );
  const { sessions } = await getAuthCollections();

  await sessions.insertOne({
    _id: hashToken(token),
    userId: user.id,
    createdAt,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, token, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === "production" ||
      configuredOrigin.protocol === "https:",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function deleteSession(request: Request): Promise<void> {
  const token = getCookie(request.headers.get("cookie"), sessionCookieName);
  if (token && isOpaqueToken(token)) {
    const { sessions } = await getAuthCollections();
    await sessions.deleteOne({ _id: hashToken(token) });
  }

  const cookieStore = await cookies();
  cookieStore.delete(sessionCookieName);
}

export async function getApiAuth(
  request: Request,
): Promise<{ ok: true; user: AuthUser } | { ok: false; response: Response }> {
  await connection();

  try {
    const user = await getUserForToken(
      getCookie(request.headers.get("cookie"), sessionCookieName),
    );

    if (!user) {
      return {
        ok: false,
        response: Response.json(
          { error: "Sign in to access your library." },
          { status: 401 },
        ),
      };
    }

    await claimLegacyLibrary(user);
    return { ok: true, user };
  } catch (error) {
    console.error("Could not verify the API session:", error);
    return {
      ok: false,
      response: Response.json(
        { error: "Could not verify your session. Try again shortly." },
        { status: 503 },
      ),
    };
  }
}

export async function requirePageUser(): Promise<AuthUser> {
  const cookieStore = await cookies();
  const user = await getUserForToken(cookieStore.get(sessionCookieName)?.value);
  if (!user) redirect("/login");

  await claimLegacyLibrary(user);
  return user;
}

export function validateAuthRequest(request: Request): Response | null {
  if (
    process.env.NODE_ENV === "production" &&
    configuredOrigin.protocol !== "https:"
  ) {
    return authError("APP_ORIGIN must use HTTPS in production.", 503);
  }

  if (request.headers.get("origin") !== authOrigin) {
    return authError("Request origin is not allowed.", 403);
  }

  return null;
}

export function authError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

async function getUserForToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token || !isOpaqueToken(token)) return null;

  const { sessions, users } = await getAuthCollections();
  const session = await sessions.findOne({
    _id: hashToken(token),
    expiresAt: { $gt: new Date() },
  });

  if (!session) return null;

  const user = await users.findOne({ _id: session.userId });
  return user ? toAuthUser(user) : null;
}

function toAuthUser(user: UserRecord): AuthUser {
  return { id: user._id, email: user.email, emailVerified: true };
}

function getCookie(cookieHeader: string | null, name: string): string | undefined {
  const cookie = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  return cookie?.slice(name.length + 1);
}

async function claimLegacyLibrary(user: AuthUser): Promise<void> {
  const configuredOwner = process.env.LEGACY_LIBRARY_OWNER_EMAIL
    ?.trim()
    .toLocaleLowerCase("en-US");

  if (!configuredOwner || user.email !== configuredOwner) return;

  const collection = await getMediaCollection();
  await collection.updateMany(
    { ownerId: { $exists: false } },
    { $set: { ownerId: user.id } },
  );
}
