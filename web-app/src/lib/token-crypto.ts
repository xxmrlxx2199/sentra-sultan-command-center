import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

const TOKEN_PREFIX = "enc:v1:";
const KEY_SALT = "sentra-sultan-token-salt-v1";
const KEY_INFO = "api-token-at-rest-aes-256-gcm";

function getTokenEncryptionKey(): Buffer {
  const rawSecret =
    process.env.TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SESSION_SECRET?.trim() ||
    "";
  if (rawSecret.length < 16) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY atau AUTH_SESSION_SECRET (min 16 karakter) wajib disetel untuk enkripsi token API."
    );
  }
  return Buffer.from(hkdfSync("sha256", rawSecret, KEY_SALT, KEY_INFO, 32));
}

export function isEncryptedToken(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(TOKEN_PREFIX);
}

/** Mengenkripsi token API dengan AES-256-GCM sebelum disimpan ke PostgreSQL. */
export function encryptTokenAtRest(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return "";
  if (isEncryptedToken(trimmed)) return trimmed;

  const key = getTokenEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${TOKEN_PREFIX}${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/** Mendekripsi token at-rest; fallback mengembalikan plaintext lama jika belum berprefiks `enc:v1:`. */
export function decryptTokenAtRest(stored: unknown): string | undefined {
  if (typeof stored !== "string") return undefined;
  const trimmed = stored.trim();
  if (!trimmed) return undefined;
  if (!isEncryptedToken(trimmed)) return trimmed;

  const payload = trimmed.slice(TOKEN_PREFIX.length);
  const parts = payload.split(".");
  if (parts.length !== 3) return undefined;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return undefined;

  try {
    const key = getTokenEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) {
      return undefined;
    }
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8").trim();
    return decrypted || undefined;
  } catch {
    return undefined;
  }
}
