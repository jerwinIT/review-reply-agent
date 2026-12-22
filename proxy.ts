import { NextResponse, type NextRequest } from "next/server";

import { safeEqual } from "./lib/auth.ts";

/** Password-protects the approval page. The API routes check their own secret. */
export function proxy(req: NextRequest) {
  const password = process.env.APPROVAL_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Set APPROVAL_PASSWORD before running in production.", { status: 503 });
  }
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = Buffer.from(encoded, "base64").toString();
    if (safeEqual(decoded.slice(decoded.indexOf(":") + 1), password)) return NextResponse.next();
  }
  return new NextResponse("Password required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Reply desk"' },
  });
}

export const config = { matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"] };
