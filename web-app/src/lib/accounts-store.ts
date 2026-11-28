import fs from "fs";
import path from "path";
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import type { UserRole } from "@/lib/auth";

const MAX_STORED_ACCOUNTS = 200;

export interface StoredAccountRecord {
  id: string;
  name: string;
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

interface AccountsDatabase {
  accounts: StoredAccountRecord[];
}

export class AccountValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AccountValidationError";
    this.status = status;
  }
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set(["admin", "operator", "viewer"]);
let writeQueue: Promise<void> = Promise.resolve();

function getStoragePaths() {
  const baseRoot =
    process.env.VERCEL === "1"
      ? "/tmp"
      : /*turbopackIgnore: true*/ process.cwd();
  const storageDir = path.join(/*turbopackIgnore: true*/ baseRoot, ".storage_accounts");
  const dbFile = path.join(/*turbopackIgnore: true*/ storageDir, "accounts_db.json");
  return { storageDir, dbFile };
}

function ensureStorageDir() {
  const { storageDir } = getStoragePaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ storageDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ storageDir, { recursive: true, mode: 0o700 });
    }
  } catch {
    // Ignore concurrent mkdir races
  }
}

function loadAccountsDb(): AccountsDatabase {
  const { dbFile } = getStoragePaths();
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ dbFile)) {
      const parsed = JSON.parse(
        fs.readFileSync(/*turbopackIgnore: true*/ dbFile, "utf-8")
      ) as Partial<AccountsDatabase>;
      if (parsed && Array.isArray(parsed.accounts)) {
        return { accounts: parsed.accounts };
      }
    }
  } catch (err) {
    console.warn("[AccountStore] Gagal membaca accounts_db.json:", err);
  }
  return { accounts: [] };
}

function writeAccountsDbAtomic(db: AccountsDatabase): void {
  ensureStorageDir();
  const { storageDir, dbFile } = getStoragePaths();
  const tmpFile = path.join(
    /*turbopackIgnore: true*/ storageDir,
    `accounts_db.${process.pid}.${Date.now()}.tmp`
  );
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpFile, JSON.stringify(db, null, 2), {
      encoding: "utf-8",
      mode: 0o600,
    });
    fs.renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ dbFile);
  } catch (err) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ tmpFile)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ tmpFile);
      }
    } catch {
      // Ignore temp cleanup failure
    }
    throw err;
  }
}

async function runSerialized<T>(fn: () => T): Promise<T> {
  const prev = writeQueue;
  let resolveNext!: () => void;
  writeQueue = new Promise<void>((res) => {
    resolveNext = res;
  });
  await prev;
  try {
    return fn();
  } finally {
    resolveNext();
  }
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

export function listPublicAccounts(): PublicAccountRecord[] {
  const db = loadAccountsDb();
  return [...db.accounts]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map(toPublicAccount);
}

export function getAccountSessionState(
  id: string
): { role: UserRole; sessionVersion?: string } | null {
  if (!id) return null;
  const db = loadAccountsDb();
  const found = db.accounts.find((acc) => acc.id === id);
  if (!found) return null;
  return { role: found.role, sessionVersion: found.sessionVersion };
}

export async function createAccount(params: {
  name: unknown;
  email: unknown;
  phone: unknown;
  password: unknown;
  role?: UserRole;
  createdBy: "self-register" | "admin";
}): Promise<PublicAccountRecord> {
  const name = normalizeName(params.name);
  const email = normalizeEmail(params.email);
  const phone = normalizePhone(params.phone);
  const password = validatePasswordInput(params.password);
  const role = params.role ?? "operator";
  const passwordHash = await hashPasswordScrypt(password);

  return runSerialized(() => {
    const db = loadAccountsDb();
    if (db.accounts.length >= MAX_STORED_ACCOUNTS) {
      throw new AccountValidationError(
        `Batas kapasitas maksimum (${MAX_STORED_ACCOUNTS} akun) telah tercapai. Hubungi Admin.`,
        400
      );
    }
    const duplicate = db.accounts.some((acc) => acc.email === email);
    if (duplicate) {
      throw new AccountValidationError("Email sudah terdaftar. Gunakan email lain.", 409);
    }

    const now = new Date().toISOString();
    const record: StoredAccountRecord = {
      id: randomUUID(),
      name,
      email,
      phone,
      role,
      passwordHash,
      sessionVersion: randomBytes(16).toString("hex"),
      createdBy: params.createdBy,
      createdAt: now,
      updatedAt: now,
    };

    db.accounts.push(record);
    writeAccountsDbAtomic(db);
    return toPublicAccount(record);
  });
}

export async function updateAccountById(
  id: string,
  patch: {
    name?: unknown;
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

  return runSerialized(() => {
    const db = loadAccountsDb();
    const idx = db.accounts.findIndex((acc) => acc.id === id);
    if (idx === -1) return null;

    const current = db.accounts[idx];
    const nextName = patch.name !== undefined ? normalizeName(patch.name) : current.name;
    const nextEmail = patch.email !== undefined ? normalizeEmail(patch.email) : current.email;
    const nextPhone = patch.phone !== undefined ? normalizePhone(patch.phone) : current.phone;
    const nextRole =
      patch.role !== undefined ? normalizeRole(patch.role, current.role) : current.role;

    if (
      nextEmail !== current.email &&
      db.accounts.some((acc) => acc.id !== id && acc.email === nextEmail)
    ) {
      throw new AccountValidationError("Email sudah digunakan oleh akun lain.", 409);
    }

    const roleOrPasswordChanged = hasPasswordReset || nextRole !== current.role;
    const nextHash = preparedPasswordHash ?? current.passwordHash;
    const nextSessionVersion = roleOrPasswordChanged
      ? randomBytes(16).toString("hex")
      : current.sessionVersion || randomBytes(16).toString("hex");

    const updated: StoredAccountRecord = {
      ...current,
      name: nextName,
      email: nextEmail,
      phone: nextPhone,
      role: nextRole,
      passwordHash: nextHash,
      sessionVersion: nextSessionVersion,
      updatedAt: new Date().toISOString(),
    };

    db.accounts[idx] = updated;
    writeAccountsDbAtomic(db);
    return toPublicAccount(updated);
  });
}

export async function deleteAccountById(id: string): Promise<boolean> {
  return runSerialized(() => {
    const db = loadAccountsDb();
    const before = db.accounts.length;
    db.accounts = db.accounts.filter((acc) => acc.id !== id);
    if (db.accounts.length === before) return false;
    writeAccountsDbAtomic(db);
    return true;
  });
}

const DUMMY_SCRYPT_SALT = "0123456789abcdef0123456789abcdef";

export async function authenticateStoredAccount(params: {
  password: string;
  email?: string;
}): Promise<{ account: PublicAccountRecord; sessionVersion?: string } | null> {
  if (!params.password) return null;
  const cleanEmail = params.email?.trim().toLowerCase();
  // Akun DB selalu mewajibkan email agar tidak terjadi tabrakan password atau scan linear.
  if (!cleanEmail) return null;

  const db = loadAccountsDb();
  const found = db.accounts.find((acc) => acc.email === cleanEmail);
  if (!found) {
    await deriveScryptAsync(params.password, DUMMY_SCRYPT_SALT).catch(() => null);
    return null;
  }

  const valid = await verifyPasswordScrypt(params.password, found.passwordHash);
  if (!valid) return null;

  return {
    account: toPublicAccount(found),
    sessionVersion: found.sessionVersion,
  };
}
