import "server-only";

import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { betterAuth } from "better-auth";
import { captcha, magicLink } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import nodemailer from "nodemailer";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getMediaCollection, getMongoDatabase } from "@/lib/mongodb";

const configuredBaseURL = new URL(
  process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
);
const baseURL = configuredBaseURL.origin;
const baseHostname = configuredBaseURL.hostname;

export const auth = betterAuth({
  appName: "Afterglow",
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [baseURL],
  database: mongodbAdapter(getMongoDatabase(), { transaction: false }),
  emailAndPassword: {
    enabled: false,
  },
  plugins: [
    magicLink({
      expiresIn: 5 * 60,
      rateLimit: { window: 5 * 60, max: 3 },
      sendMagicLink: async ({ email, url }) => {
        const host = process.env.SMTP_HOST?.trim();
        const from = process.env.SMTP_FROM?.trim();
        const port = Number(process.env.SMTP_PORT ?? "587");
        const username = process.env.SMTP_USER?.trim();
        const password = process.env.SMTP_PASSWORD;

        if (
          !host ||
          !from ||
          !Number.isInteger(port) ||
          port < 1 ||
          port > 65535 ||
          Boolean(username) !== Boolean(password)
        ) {
          throw new Error("SMTP is not configured correctly.");
        }

        const transport = nodemailer.createTransport({
          host,
          port,
          secure: process.env.SMTP_SECURE === "true",
          ...(username && password
            ? { auth: { user: username, pass: password } }
            : {}),
        });
        const safeURL = escapeHtml(url);

        await transport.sendMail({
          from,
          to: email,
          subject: "Your Afterglow sign-in link",
          text: `Use this one-time link to sign in to Afterglow. It expires in 5 minutes:\n\n${url}`,
          html: `<p>Use this one-time link to sign in to Afterglow. It expires in 5 minutes.</p><p><a href="${safeURL}">Sign in to Afterglow</a></p><p>If you did not request this link, you can ignore this email.</p>`,
        });
      },
    }),
    passkey({
      rpID: baseHostname,
      rpName: "Afterglow",
      origin: baseURL,
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    }),
    captcha({
      provider: "google-recaptcha",
      secretKey: process.env.RECAPTCHA_V2_SECRET_KEY ?? "",
      endpoints: [
        "/sign-in/magic-link",
        "/passkey/verify-authentication",
      ],
      allowedHostnames: [baseHostname],
    }),
    nextCookies(),
  ],
});

export type AuthUser = typeof auth.$Infer.Session.user;

type ApiAuthResult =
  | { ok: true; user: AuthUser }
  | { ok: false; response: Response };

export async function getApiAuth(request: Request): Promise<ApiAuthResult> {
  await connection();

  try {
    const user = await getVerifiedUser(request.headers);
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
  const user = await getVerifiedUser(await headers());
  if (!user) redirect("/login");

  await claimLegacyLibrary(user);
  return user;
}

async function getVerifiedUser(requestHeaders: Headers): Promise<AuthUser | null> {
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
}

async function claimLegacyLibrary(user: AuthUser): Promise<void> {
  const configuredOwner = process.env.LEGACY_LIBRARY_OWNER_EMAIL
    ?.trim()
    .toLocaleLowerCase();

  if (
    !configuredOwner ||
    !user.emailVerified ||
    user.email.toLocaleLowerCase() !== configuredOwner
  ) {
    return;
  }

  const collection = await getMediaCollection();
  await collection.updateMany(
    { ownerId: { $exists: false } },
    { $set: { ownerId: user.id } },
  );
}

function escapeHtml(value: string): string {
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
