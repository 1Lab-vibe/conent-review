import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "a1_session";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s) return null;
  return new TextEncoder().encode(s);
}

async function requireJwt(req: NextRequest) {
  const tok = req.cookies.get(COOKIE)?.value;
  const s = secret();
  if (!tok || !s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    await jwtVerify(tok, s);
    return null;
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/auth/login")) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/telegram/webhook")) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/invite-codes/verify")) {
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/submissions") ||
    pathname.startsWith("/criteria") ||
    pathname.startsWith("/prompts") ||
    pathname.startsWith("/users") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/audit")
  ) {
    const tok = req.cookies.get(COOKIE)?.value;
    const s = secret();
    if (!tok || !s) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    try {
      await jwtVerify(tok, s);
      return NextResponse.next();
    } catch {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  if (pathname.startsWith("/api/")) {
    const denied = await requireJwt(req);
    if (denied) return denied;
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/submissions/:path*",
    "/criteria/:path*",
    "/prompts/:path*",
    "/users/:path*",
    "/settings/:path*",
    "/audit/:path*",
    "/api/:path*",
  ],
};
