import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import type { UserRole } from "@/lib/auth";
import { queryDb, withDbTransaction } from "@/lib/db";

const MAX_STORED_ACCOUNTS = 200;

export interface StoredAccountRecord {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
  sessionVersion?: string;
  createdBy: "self-register" | "admin";
  createdAt: string;
  updatedAt: string;
}

export type PublicAccountRecord = Omit<StoredAccountRecord, "passwordHash" | "sessionVersion">;

export class AccountValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AccountValidationError";
    this.status = status;
  }
}

interface AccountRow {
  id: string;
  name: string;
  username?: string | null;
  email: string | null;
  phone: string;
  role: UserRole;
  password_hash: string;
  session_version: string;
  created_by: "self-register" | "admin";
  created_at: Date | string;
  updated_at: Date | string;
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set(["admin", "operator", "viewer"]);

function rowToStoredAccount(row: AccountRow): StoredAccountRecord {
  return {
    id: row.id,
    name: row.name,
    username: row.username?.trim() || row.email?.trim() || "",
    email: row.email?.trim() || "",
    phone: row.phone,
    role: row.role,
    passwordHash: row.password_hash,
    sessionVersion: row.session_version,
    createdBy: row.created_by,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function deriveScryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPasswordScrypt(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await deriveScryptAsync(password, salt)).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export async function verifyPasswordScrypt(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = await deriveScryptAsync(password, salt);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function normalizeName(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AccountValidationError("Nama lengkap wajib diisi.");
  }
  const clean = raw.replace(/\s+/g, " ").trim();
  if (clean.length < 2 || clean.length > 80) {
    throw new AccountValidationError("Nama harus terdiri dari 2–80 karakter.");
  }
  return clean;
}

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AccountValidationError("Username wajib diisi.");
  }
  const clean = raw.trim().toLowerCase().replace(/^@+/, "");
  if (!clean || clean.length < 3 || clean.length > 40 || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(clean)) {
    throw new AccountValidationError(
      "Username harus 3–40 karakter (diawali huruf/angka, boleh memakai titik, garis bawah, atau tanda hubung)."
    );
  }
  return clean;
}

export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AccountValidationError("Alamat email wajib diisi.");
  }
  const clean = raw.trim().toLowerCase();
  if (!clean || clean.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
    throw new AccountValidationError("Format alamat email tidak valid.");
  }
  return clean;
}

export function normalizePhone(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AccountValidationError("Nomor HP wajib diisi.");
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 24 || !/^[+\d\s()-]+$/.test(trimmed)) {
    throw new AccountValidationError("Nomor HP hanya boleh berisi angka, +, spasi, atau tanda hubung.");
  }
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (digitsOnly.length < 8 || digitsOnly.length > 16) {
    throw new AccountValidationError("Nomor HP harus terdiri dari 8–16 digit angka.");
  }
  return trimmed.startsWith("+") ? `+${digitsOnly}` : digitsOnly;
}

export function validatePasswordInput(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AccountValidationError("Kata sandi wajib diisi.");
  }
  if (raw.trim().length < 8 || raw.length > 128) {
    throw new AccountValidationError("Kata sandi minimal 8 karakter (maksimal 128 karakter).");
  }
  return raw;
}

export function normalizeRole(raw: unknown, fallback: UserRole = "operator"): UserRole {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "string" && VALID_ROLES.has(raw as UserRole)) {
    return raw as UserRole;
  }
  throw new AccountValidationError("Role akun tidak valid.");
}

export function toPublicAccount(record: StoredAccountRecord): PublicAccountRecord {
  const { passwordHash: _omitted, sessionVersion: _omittedSv, ...publicPart } = record;
  void _omitted;
  void _omittedSv;
  return publicPart;
}

export async function listPublicAccounts(): Promise<PublicAccountRecord[]> {
  const res = await queryDb<AccountRow>(
    `SELECT id, name, username, email, phone, role, password_hash, session_version, created_by, created_at, updated_at
     FROM accounts
     ORDER BY created_at DESC`
  );
  return res.rows.map((row) => toPublicAccount(rowToStoredAccount(row)));
}

export async function getAccountSessionState(
  id: string
): Promise<{ role: UserRole; sessionVersion?: string } | null> {
  if (!id) return null;
  const res = await queryDb<{ role: UserRole; session_version: string }>(
    "SELECT role, session_version FROM accounts WHERE id = $1",
    [id]
  );
  const found = res.rows[0];
  if (!found) return null;
  return { role: found.role, sessionVersion: found.session_version };
}

export async function createAccount(params: {
  name: unknown;
  username?: unknown;
  email?: unknown;
  phone: unknown;
  password: unknown;
  role?: UserRole;
  createdBy: "self-register" | "admin";
}): Promise<PublicAccountRecord> {
  const name = normalizeName(params.name);
  const hasUsername =
    params.username !== undefined &&
    params.username !== null &&
    String(params.username).trim() !== "";
  const hasEmail =
    params.email !== undefined &&
    params.email !== null &&
    String(params.email).trim() !== "";

  if (!hasUsername && !hasEmail) {
    throw new AccountValidationError("Username wajib diisi.");
  }

  const email = hasEmail ? normalizeEmail(params.email) : null;
  const username = hasUsername
    ? normalizeUsername(params.username)
    : email
    ? email.toLowerCase()
    : null;
  const phone = normalizePhone(params.phone);
  const password = validatePasswordInput(params.password);
  const role = params.role ?? "operator";
  const passwordHash = await hashPasswordScrypt(password);
  const id = randomUUID();
  const sessionVersion = randomBytes(16).toString("hex");

  return withDbTransaction(async (client) => {
    const countRes = await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM accounts");
    if (Number(countRes.rows[0]?.cnt || 0) >= MAX_STORED_ACCOUNTS) {
      throw new AccountValidationError(
        `Batas kapasitas maksimum (${MAX_STORED_ACCOUNTS} akun) telah tercapai. Hubungi Admin.`,
        400
      );
    }

    try {
      const insertRes = await client.query<AccountRow>(
        `INSERT INTO accounts (id, name, username, email, phone, role, password_hash, session_version, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, name, username, email, phone, role, password_hash, session_version, created_by, created_at, updated_at`,
        [id, name, username, email, phone, role, passwordHash, sessionVersion, params.createdBy]
      );
      return toPublicAccount(rowToStoredAccount(insertRes.rows[0]));
    } catch (err: unknown) {
      const pgErr = err as { code?: string; constraint?: string };
      if (pgErr?.code === "23505") {
        const isUsernameDup = pgErr.constraint?.includes("username") || (!email && hasUsername);
        throw new AccountValidationError(
          isUsernameDup
            ? "Username sudah terdaftar. Gunakan username lain."
            : "Email sudah terdaftar. Gunakan email lain.",
          409
        );
      }
      throw err;
    }
  });
}

export async function updateAccountById(
  id: string,
  patch: {
    name?: unknown;
    username?: unknown;
    email?: unknown;
    phone?: unknown;
    role?: unknown;
    password?: unknown;
  }
): Promise<PublicAccountRecord | null> {
  const hasPasswordReset =
    patch.password !== undefined && String(patch.password).length > 0;
  const preparedPasswordHash = hasPasswordReset
    ? await hashPasswordScrypt(validatePasswordInput(patch.password))
    : undefined;

  return withDbTransaction(async (client) => {
    const existingRes = await client.query<AccountRow>(
      `SELECT id, name, username, email, phone, role, password_hash, session_version, created_by, created_at, updated_at
       FROM accounts
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );
    const currentRow = existingRes.rows[0];
    if (!currentRow) return null;

    const current = rowToStoredAccount(currentRow);
    const nextName = patch.name !== undefined ? normalizeName(patch.name) : current.name;
    const nextUsername =
      patch.username !== undefined
        ? normalizeUsername(patch.username)
        : currentRow.username ?? (current.email || null);
    const nextEmail =
      patch.email !== undefined
        ? String(patch.email).trim() === ""
          ? null
          : normalizeEmail(patch.email)
        : currentRow.email;
    const nextPhone = patch.phone !== undefined ? normalizePhone(patch.phone) : current.phone;
    const nextRole =
      patch.role !== undefined ? normalizeRole(patch.role, current.role) : current.role;

    const roleOrPasswordChanged = hasPasswordReset || nextRole !== current.role;
    const nextHash = preparedPasswordHash ?? current.passwordHash;
    const nextSessionVersion = roleOrPasswordChanged
      ? randomBytes(16).toString("hex")
      : current.sessionVersion || randomBytes(16).toString("hex");

    try {
      const updateRes = await client.query<AccountRow>(
        `UPDATE accounts
         SET name = $2,
             username = $3,
             email = $4,
             phone = $5,
             role = $6,
             password_hash = $7,
             session_version = $8,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, name, username, email, phone, role, password_hash, session_version, created_by, created_at, updated_at`,
        [id, nextName, nextUsername, nextEmail, nextPhone, nextRole, nextHash, nextSessionVersion]
      );
      return toPublicAccount(rowToStoredAccount(updateRes.rows[0]));
    } catch (err: unknown) {
      const pgErr = err as { code?: string; constraint?: string };
      if (pgErr?.code === "23505") {
        const isUsernameDup = pgErr.constraint?.includes("username") || patch.username !== undefined;
        throw new AccountValidationError(
          isUsernameDup
            ? "Username sudah digunakan oleh akun lain."
            : "Email sudah digunakan oleh akun lain.",
          409
        );
      }
      throw err;
    }
  });
}

export async function deleteAccountById(id: string): Promise<boolean> {
  const res = await queryDb("DELETE FROM accounts WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

const DUMMY_SCRYPT_SALT = "0123456789abcdef0123456789abcdef";

function normalizeLoginIdentifier(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLowerCase().replace(/^@+/, "");
}

export async function storedAccountIdentifierExists(identifier: string): Promise<boolean> {
  const clean = normalizeLoginIdentifier(identifier);
  if (!clean) return false;
  const res = await queryDb<{ id: string }>(
    `SELECT id FROM accounts
     WHERE LOWER(username) = $1
        OR LOWER(email) = $1
        OR LOWER(REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g')) = $1
     LIMIT 1`,
    [clean]
  );
  return Boolean(res.rows[0]);
}

export async function authenticateStoredAccount(params: {
  password: string;
  username?: string;
  email?: string;
}): Promise<{ account: PublicAccountRecord; sessionVersion?: string } | null> {
  if (!params.password) return null;
  const cleanIdentifier = normalizeLoginIdentifier(params.username ?? params.email ?? "");
  if (!cleanIdentifier) return null;

  const res = await queryDb<AccountRow>(
    `SELECT id, name, username, email, phone, role, password_hash, session_version, created_by, created_at, updated_at
     FROM accounts
     WHERE LOWER(username) = $1
        OR LOWER(email) = $1
        OR LOWER(REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g')) = $1
     LIMIT 10`,
    [cleanIdentifier]
  );
  if (res.rows.length === 0) {
    await deriveScryptAsync(params.password, DUMMY_SCRYPT_SALT).catch(() => null);
    return null;
  }

  for (const row of res.rows) {
    const found = rowToStoredAccount(row);
    const valid = await verifyPasswordScrypt(params.password, found.passwordHash);
    if (valid) {
      return {
        account: toPublicAccount(found),
        sessionVersion: found.sessionVersion,
      };
    }
  }

  return null;
}
