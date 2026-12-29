import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";

const production = process.env.NODE_ENV === "production";

// The __Host- prefix makes browsers refuse the cookie unless it is Secure and host-only.
export const AUTH_COOKIE = production ? "__Host-atelier-auth" : "atelier-auth";
const cookieOptions = { name: AUTH_COOKIE, path: "/", httpOnly: true, sameSite: "lax", secure: production } as const;

function config() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  // A secret key here would bypass row level security, so it counts as not configured.
  if (!key || key.startsWith("sb_secret_")) return null;
  try {
    const url = new URL(process.env.SUPABASE_URL?.trim() ?? "");
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    return url.protocol === "https:" || local ? { url: url.origin, key } : null;
  } catch {
    return null;
  }
}

export const authConfigured = () => config() !== null;

/** Session cookies of the current request. Server Components can read but not write them. */
async function requestCookies(): Promise<CookieMethodsServer> {
  const store = await cookies();
  return {
    getAll: () => store.getAll(),
    setAll(list) {
      try {
        for (const { name, value, options } of list) store.set(name, value, options);
      } catch {
        // Rendering a page: proxy.ts has already refreshed the session.
      }
    },
  };
}

/** For database queries. Always the publishable key, so row level security applies. */
export async function createDbClient() {
  const c = config();
  return c && createServerClient(c.url, c.key, { cookieOptions, cookies: await requestCookies() });
}

/**
 * For sign-in and session calls only. With SUPABASE_SECRET_KEY set, Supabase counts attempts
 * against the visitor's address instead of the server's. That key bypasses row level security,
 * so only `auth` is handed out. Vercel sets the address header itself; elsewhere it can be forged.
 */
export async function createAuthClient(headers: Headers, methods?: CookieMethodsServer) {
  const c = config();
  if (!c) return null;
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  const ip = process.env.VERCEL ? headers.get("x-forwarded-for")?.split(",")[0].trim() : undefined;
  const forward = secret && ip;
  return createServerClient(c.url, forward ? secret : c.key, {
    cookieOptions,
    cookies: methods ?? (await requestCookies()),
    ...(forward && { global: { headers: { "Sb-Forwarded-For": ip } } }),
  }).auth;
}

export type AuthClient = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

/** Removes the session from this browser even when Supabase cannot be reached. */
export async function clearAuthCookies() {
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (name === AUTH_COOKIE || name.startsWith(`${AUTH_COOKIE}.`)) {
      store.set(name, "", { ...cookieOptions, name, maxAge: 0 });
    }
  }
}
