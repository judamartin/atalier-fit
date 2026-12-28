import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const MIN_CODE_LENGTH = 12;
const MIN_SECRET_LENGTH = 32;
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

const production = process.env.NODE_ENV === "production";
// The __Host- prefix makes browsers refuse the cookie unless it is Secure and host-only.
export const SESSION_COOKIE = production ? "__Host-atelier-session" : "atelier-session";

function config() {
  const code = process.env.ACCESS_CODE?.trim() ?? "";
  const secret = process.env.SESSION_SECRET?.trim() ?? "";
  if (code.length < MIN_CODE_LENGTH || secret.length < MIN_SECRET_LENGTH) return null;
  return { code, secret };
}

/**
 * `next dev` with no ACCESS_CODE runs without a passcode. Builds always have
 * NODE_ENV=production, so a deployment without one stays locked.
 */
const openForLocalDev = () =>
  process.env.NODE_ENV === "development" && !process.env.ACCESS_CODE?.trim();

/** The owner's explicit choice to run without a passcode. Any other value keeps the site locked. */
const publicAccess = () => process.env.PUBLIC_ACCESS?.trim() === "true";

export const passcodeSkipped = () => publicAccess() || openForLocalDev();

/** Checking the host stops other sites reaching the open server through DNS rebinding. */
const isLocalHost = (request: Request) =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(request.headers.get("host") ?? "");

export const authConfigured = () => config() !== null;

const digest = (value: string) => createHash("sha256").update(value).digest();
const equal = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** The passcode is part of the signature, so changing it signs everyone out. */
const sign = (expires: string, { code, secret }: { code: string; secret: string }) =>
  createHmac("sha256", secret).update(JSON.stringify([expires, code])).digest("base64url");

export function checkCode(attempt: string): boolean {
  const c = config();
  return c !== null && equal(attempt.trim(), c.code);
}

export function createSession(now = Date.now()): string {
  const c = config();
  if (!c) throw new Error("Access is not configured");
  const expires = String(Math.floor(now / 1000) + SESSION_SECONDS);
  return `${expires}.${sign(expires, c)}`;
}

export function verifySession(token: string | undefined, now = Date.now()): boolean {
  const c = config();
  if (!c || !token) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!signature || rest.length > 0 || !equal(signature, sign(expires, c))) return false;
  return Number(expires) * 1000 > now;
}

export function sessionCookie(value: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${production ? "; Secure" : ""}`;
}

export function hasSession(request: Request): boolean {
  if (publicAccess()) return true;
  if (openForLocalDev()) return isLocalHost(request);
  const pairs = (request.headers.get("cookie") ?? "").split(/;\s*/);
  const pair = pairs.find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  return verifySession(pair?.slice(SESSION_COOKIE.length + 1));
}
