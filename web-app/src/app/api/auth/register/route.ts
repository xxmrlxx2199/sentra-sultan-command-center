import { NextRequest, NextResponse } from "next/server";
import {
  constantTimeEqualStrings,
  getAuthEnvStatus,
  UserRole,
  verifySameOrigin,
} from "@/lib/auth";
import {
  AccountValidationError,
  createAccount,
} from "@/lib/accounts-store";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas-origin ditolak." },
      { status: 403 }
    );
  }

  const clientIp = getClientIp(req);
  const rl = await checkRateLimitAsync("auth-register", clientIp, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const env = getAuthEnvStatus();
  if (!env.isConfigured) {
    return NextResponse.json(
      {
        success: false,
        error: "Autentikasi server belum dikonfigurasi.",
      },
      { status: 503 }
    );
  }

  // Fail-closed: pendaftaran mandiri publik dinonaktifkan kecuali REGISTRATION_INVITE_CODE dikonfigurasi
  if (!env.selfRegisterEnabled) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Pendaftaran akun mandiri sedang dinonaktifkan. Hubungi Administrator untuk dibuatkan akun melalui panel /akun.",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "Payload pendaftaran tidak valid." },
        { status: 400 }
      );
    }

    const suppliedInvite =
      typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";
    if (!suppliedInvite || !(await constantTimeEqualStrings(suppliedInvite, env.inviteCode))) {
      return NextResponse.json(
        {
          success: false,
          error: "Kode undangan tim tidak valid atau tidak cocok.",
        },
        { status: 403 }
      );
    }

    const requestedRole = typeof body.role === "string" ? body.role : "";
    if (requestedRole === "admin") {
      return NextResponse.json(
        {
          success: false,
          error: "Role Admin hanya dapat ditetapkan oleh Admin di dalam dashboard.",
        },
        { status: 403 }
      );
    }

    const safeRole: UserRole = requestedRole === "viewer" ? "viewer" : "operator";
    const account = await createAccount({
      name: body.nama ?? body.name,
      username: body.username,
      email: body.email,
      phone: body.noHp ?? body.no_hp ?? body.phone,
      password: body.password,
      role: safeRole,
      createdBy: "self-register",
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
      { success: false, error: "Gagal memproses pendaftaran akun." },
      { status: 500 }
    );
  }
}
