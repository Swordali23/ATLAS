import { NextResponse, type NextRequest } from "next/server";

/**
 * Atlas n'a pas de mot de passe : il ne doit répondre qu'à cette machine. On refuse
 * donc les noms d'hôte étrangers et les écritures lancées par un autre site web.
 */
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const refuse = () => NextResponse.json({ error: "Atlas ne répond qu’à cette machine." }, { status: 403 });
  if (!LOCAL.test(host)) return refuse();
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin && origin !== `http://${host}` && origin !== `https://${host}`) return refuse();
  } else if (request.nextUrl.pathname.startsWith("/api/") && request.headers.get("sec-fetch-site") === "cross-site") {
    return refuse();
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
