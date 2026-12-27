import "server-only";

import nodemailer from "nodemailer";
import { authOrigin, escapeHtml } from "@/lib/auth";

export async function sendMagicLink(email: string, token: string): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const port = Number(process.env.SMTP_PORT ?? "587");
  const username = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const secureValue = process.env.SMTP_SECURE ?? "false";
  const secure = secureValue === "true";

  if (
    !host ||
    !from ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    (secureValue !== "true" && secureValue !== "false") ||
    !username ||
    !password
  ) {
    throw new Error("SMTP is not configured correctly.");
  }

  const url = new URL("/auth/verify", authOrigin);
  url.searchParams.set("token", token);
  const signInURL = url.toString();
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure,
    auth: { user: username, pass: password },
  });

  try {
    await transport.sendMail({
      from,
      to: email,
      subject: "Your Afterglow sign-in link",
      text: `Use this one-time link to sign in to Afterglow. It expires in 5 minutes:\n\n${signInURL}`,
      html: `<p>Use this one-time link to sign in to Afterglow. It expires in 5 minutes.</p><p><a href="${escapeHtml(signInURL)}">Sign in to Afterglow</a></p><p>If you did not request this link, you can ignore this email.</p>`,
    });
  } finally {
    transport.close();
  }
}
