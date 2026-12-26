import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DELETE, POST } from "@/app/api/session/route";
import { SESSION_SECONDS, createSession, verifySession } from "@/lib/auth";

const CODE = "correct-horse-battery";
beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", CODE);
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

const login = (body: unknown, headers = {}) =>
  POST(new Request("http://app.test/api/session", { method: "POST", body: JSON.stringify(body), headers }));

test("the right passcode sets a locked-down, valid cookie", async () => {
  const res = await login({ code: ` ${CODE} ` });
  expect(res.status).toBe(204);
  const cookie = res.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  expect(cookie).not.toContain(CODE);
  expect(verifySession(cookie.match(/=([^;]+)/)![1])).toBe(true);
});

test("wrong, malformed, oversized and cross-site logins get no cookie", async () => {
  const cases: [Response, number][] = [
    [await login({ code: "wrong" }), 401],
    [await login({ code: { length: 99 } }), 401],
    [await login(null), 401],
    [await login({ code: "x".repeat(5000) }), 400],
    [await login({ code: CODE }, { origin: "https://evil.test" }), 403],
  ];
  for (const [res, status] of cases) {
    expect(res.status).toBe(status);
    expect(res.headers.get("set-cookie")).toBeNull();
  }
});

test("sessions expire, and cannot be extended or altered", () => {
  const now = Date.now();
  const token = createSession(now);
  expect(verifySession(token, now + (SESSION_SECONDS - 5) * 1000)).toBe(true);
  expect(verifySession(token, now + (SESSION_SECONDS + 5) * 1000)).toBe(false);
  const [expires, signature] = token.split(".");
  expect(verifySession(`${Number(expires) + 1}.${signature}`, now)).toBe(false);
  for (const bad of [undefined, "", ".", expires, `${token}.x`]) expect(verifySession(bad, now)).toBe(false);
});

test("changing the passcode or the secret ends existing sessions", () => {
  const token = createSession();
  vi.stubEnv("ACCESS_CODE", "another-long-passcode");
  expect(verifySession(token)).toBe(false);
  vi.stubEnv("ACCESS_CODE", CODE);
  expect(verifySession(token)).toBe(true);
  vi.stubEnv("SESSION_SECRET", "t".repeat(32));
  expect(verifySession(token)).toBe(false);
});

test("fails closed when settings are missing or weak", async () => {
  for (const [name, value] of [["ACCESS_CODE", ""], ["ACCESS_CODE", "short"], ["SESSION_SECRET", ""]]) {
    vi.stubEnv("ACCESS_CODE", CODE);
    vi.stubEnv("SESSION_SECRET", "s".repeat(32));
    vi.stubEnv(name, value);
    expect((await login({ code: value })).status).toBe(503);
  }
});

test("sign out expires the cookie", async () => {
  const res = await DELETE(new Request("http://app.test/api/session", { method: "DELETE" }));
  expect(res.headers.get("set-cookie")).toMatch(/Max-Age=0/);
});
