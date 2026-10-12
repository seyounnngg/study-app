import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Gates the whole app (pages + API routes) behind a single shared password
// via HTTP Basic Auth. Only active when SITE_PASSWORD is set, so local dev
// (no env var) is untouched — this is meant for the public deployment only,
// since nothing else in this app checks who's calling the API routes.
export function proxy(request: NextRequest) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return NextResponse.next();

  const expected = "Basic " + btoa(`study:${password}`);
  if (request.headers.get("authorization") === expected) {
    return NextResponse.next();
  }

  return new NextResponse("인증이 필요합니다.", {
    status: 401,
    // Header values must be ASCII (ByteString) — no Korean here.
    headers: { "WWW-Authenticate": 'Basic realm="study-app"' },
  });
}

// The manifest and icons stay public: browsers fetch the manifest without
// credentials when installing to the home screen, and none of these reveal
// anything (or cost anything) beyond the app's name and logo.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|apple-icon$|app-icon/(?:192|512)$).*)"],
};
