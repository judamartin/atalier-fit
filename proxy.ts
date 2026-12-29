import { NextResponse, type NextRequest } from "next/server";
import { createAuthClient } from "@/lib/supabase";

/** Per-request nonce: only scripts that Next.js itself rendered can run. */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const refreshed = await refreshSession(request);
  const headers = new Headers(request.headers); // includes any refreshed cookies
  headers.set("Content-Security-Policy", csp); // Next.js reads the nonce from here
  const response = NextResponse.next({ request: { headers } });
  for (const { name, value, options } of refreshed.cookies) response.cookies.set(name, value, options);
  for (const [name, value] of Object.entries(refreshed.headers)) response.headers.set(name, value);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

type SetAll = NonNullable<NonNullable<Parameters<typeof createAuthClient>[1]>["setAll"]>;

/** Pages cannot write cookies, so an expired session is renewed here, for the page and the browser. */
async function refreshSession(request: NextRequest) {
  const changes = { cookies: [] as Parameters<SetAll>[0], headers: {} as Record<string, string> };
  const auth = await createAuthClient(request.headers, {
    getAll: () => request.cookies.getAll(),
    setAll(list, headers) {
      for (const { name, value } of list) request.cookies.set(name, value);
      changes.cookies.push(...list);
      Object.assign(changes.headers, headers);
    },
  });
  await auth?.getClaims();
  return changes;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|icon.svg).*)"],
};
