import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [
  /^\/me(\/|$)/,
  /^\/notifications(\/|$)/,
  /^\/events\/new(\/|$)/,
  /^\/events\/[^/]+\/(manage|edit)(\/|$)/,
  /^\/communities\/new(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/mock-pay\//,
];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!PROTECTED.some((re) => re.test(pathname))) return NextResponse.next();
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/me/:path*",
    "/notifications/:path*",
    "/events/:path*",
    "/communities/new",
    "/admin/:path*",
    "/mock-pay/:path*",
  ],
};
