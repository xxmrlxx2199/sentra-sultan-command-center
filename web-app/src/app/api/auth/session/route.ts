import { NextRequest, NextResponse } from "next/server";
import { getRequestSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getRequestSession(req);
  return NextResponse.json(
    {
      authenticated: session.authenticated,
      role: session.role,
      configured: session.configured,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
