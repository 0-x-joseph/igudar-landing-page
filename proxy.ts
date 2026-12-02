import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/** The revamped site (public/revamp, built by revamp/build.mjs) answers the home page and the five pages it designs, in every language. */
const REVAMP = /^\/(?:(?:fr|ar|ary)(?:\/|$))?(?:(?:simulator|calculator|pricing|faq|beta|terms|privacy|cookies)\/?)?$/;

/** Locale detection and prefixing (`/` → `/fr` for a French browser on first visit) for every other page. API routes and assets are left alone. */
export default function proxy(request: NextRequest) {
  if (REVAMP.test(request.nextUrl.pathname)) return NextResponse.rewrite(new URL("/revamp/index.html", request.url));
  return intl(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|images|.*\\..*).*)"],
};
