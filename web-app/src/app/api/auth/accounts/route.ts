import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import {
  AccountValidationError,
  createAccount,
  listPublicAccounts,
  normalizeRole,
} from "@/lib/accounts-store";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("auth-accounts-read", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
  });
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      success: true,
      accounts: await listPublicAccounts(),
      cloudEphemeralWarning: false,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("auth-accounts-write", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "Payload pembuatan akun tidak valid." },
        { status: 400 }
      );
    }

    const role = normalizeRole(body.role, "operator");
    const account = await createAccount({
      name: body.nama ?? body.name,
      username: body.username,
      email: body.email,
      phone: body.noHp ?? body.no_hp ?? body.phone,
      password: body.password,
      role,
      createdBy: "admin",
    });

    return NextResponse.json(
      {
        success: true,
        account,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof AccountValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Gagal menyimpan akun baru." },
      { status: 500 }
    );
  }
}
