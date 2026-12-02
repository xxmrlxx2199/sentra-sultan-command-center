import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import {
  AccountValidationError,
  deleteAccountById,
  updateAccountById,
} from "@/lib/accounts-store";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitAsync("auth-accounts-write", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json(
      { success: false, error: "ID akun tidak valid." },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "Payload pembaruan tidak valid." },
        { status: 400 }
      );
    }

    if (auth.uid && auth.uid === id && body.role !== undefined && body.role !== "admin") {
      return NextResponse.json(
        {
          success: false,
          error: "Tidak dapat menurunkan role akun Admin yang sedang digunakan.",
        },
        { status: 400 }
      );
    }

    const updated = await updateAccountById(id, {
      ...(body.nama !== undefined || body.name !== undefined
        ? { name: body.nama ?? body.name }
        : {}),
      ...(body.username !== undefined ? { username: body.username } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.noHp !== undefined || body.no_hp !== undefined || body.phone !== undefined
        ? { phone: body.noHp ?? body.no_hp ?? body.phone }
        : {}),
      ...(body.role !== undefined ? { role: body.role } : {}),
      ...(body.password !== undefined ? { password: body.password } : {}),
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, account: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof AccountValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui data akun." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitAsync("auth-accounts-write", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json(
      { success: false, error: "ID akun tidak valid." },
      { status: 400 }
    );
  }

  if (auth.uid && auth.uid === id) {
    return NextResponse.json(
      {
        success: false,
        error: "Tidak dapat menghapus akun Admin yang sedang digunakan.",
      },
      { status: 400 }
    );
  }

  const deleted = await deleteAccountById(id);
  if (!deleted) {
    return NextResponse.json(
      { success: false, error: "Akun tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
