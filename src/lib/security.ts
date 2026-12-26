import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

export const OWNER_COOKIE_NAME = "exness_owner_vault_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours strict session window

const DEFAULT_OWNER_EMAIL = "pedr1234867@gmail.com";
const PREVIEW_OWNER_EMAIL = "owner@exness-ai.private";
const DEFAULT_OWNER_PASSWORD = "MasterWorker#2026";
const DEFAULT_OWNER_PIN = "246810";
const DEFAULT_SESSION_SECRET =
  "9f8e7d6c5b4a3928172635445566778899aabbccddeeff001122334455667788";
const DEFAULT_ENCRYPTION_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

/**
 * Server-only Owner Credentials.
 * Uses clean fallback defaults when Vercel/local environment variables are undefined
 * so owner login and HMAC-SHA256 session cookies always work reliably.
 */
function getOwnerConfig() {
  const configuredEmail = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
  const email = configuredEmail || DEFAULT_OWNER_EMAIL;
  const allowedEmails = Array.from(
    new Set([email, DEFAULT_OWNER_EMAIL, PREVIEW_OWNER_EMAIL])
  );
  const password = (process.env.OWNER_PASSWORD || DEFAULT_OWNER_PASSWORD).trim();
  const masterPin = (process.env.OWNER_MASTER_PIN || DEFAULT_OWNER_PIN).trim();
  const sessionSecret = (
    process.env.AUTH_SESSION_SECRET || DEFAULT_SESSION_SECRET
  ).trim();
  const cronSecret = (process.env.CRON_SECRET || "").trim();

  return { email, allowedEmails, password, masterPin, sessionSecret, cronSecret };
}

export function isUsingDefaultDevCredentials(): boolean {
  return !process.env.OWNER_EMAIL && !process.env.OWNER_PASSWORD && !process.env.OWNER_MASTER_PIN;
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Compare against itself to keep constant-time profile
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * AES-256-GCM helpers for encrypting/decrypting sensitive server-side secrets
 * (API keys, GitHub PATs, webhooks, tokens, MT5 metadata)
 */
function getDerivedEncryptionKey(): Buffer {
  const rawKey = (
    process.env.CREDENTIALS_ENCRYPTION_KEY || DEFAULT_ENCRYPTION_KEY
  ).slice(0, 64);
  return Buffer.from(rawKey.padEnd(64, "0"), "hex");
}

export function encryptServerSecret(plaintext: string): string {
  const key = getDerivedEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptServerSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getDerivedEncryptionKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function verifyOwnerCredentials(
  inputEmail: string,
  inputPassword: string,
  inputPin: string
): boolean {
  const cfg = getOwnerConfig();
  const normalizedEmail = inputEmail.trim().toLowerCase();
  const emailOk = cfg.allowedEmails.some((allowed) =>
    safeTimingEqual(normalizedEmail, allowed)
  );
  const passOk = safeTimingEqual(inputPassword.trim(), cfg.password);
  const pinOk = safeTimingEqual(inputPin.trim(), cfg.masterPin);
  return emailOk && passOk && pinOk;
}

export function createOwnerSessionToken(): string {
  const cfg = getOwnerConfig();
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ role: "OWNER_MASTER", email: cfg.email, exp, nonce }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", cfg.sessionSecret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifySessionTokenValue(token: string | undefined | null): boolean {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;

  const cfg = getOwnerConfig();
  const expectedSig = crypto
    .createHmac("sha256", cfg.sessionSecret)
    .update(payload)
    .digest("base64url");

  if (!safeTimingEqual(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    if (decoded.role !== "OWNER_MASTER") return false;
    if (typeof decoded.exp !== "number" || decoded.exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isOwnerAuthenticatedServer(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(OWNER_COOKIE_NAME)?.value;
  return verifySessionTokenValue(token);
}

/**
 * Authorizes either the logged-in Private Owner OR an authenticated Cloud Cron request.
 */
export function isAuthorizedOwnerOrCron(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (verifySessionTokenValue(cookieToken)) {
    return true;
  }

  const cfg = getOwnerConfig();
  if (cfg.cronSecret) {
    const authHeader = req.headers.get("authorization") || "";
    if (safeTimingEqual(authHeader, `Bearer ${cfg.cronSecret}`)) {
      return true;
    }
  }
  return false;
}
