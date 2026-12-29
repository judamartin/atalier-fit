import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { DELETE, POST as login } from "@/app/api/session/route";
import { POST as signUp } from "@/app/api/account/route";
import { POST as confirm } from "@/app/api/account/confirm/route";
import { POST as resend } from "@/app/api/account/resend/route";
import { PUT as changePassword } from "@/app/api/password/route";
import { POST as forgot } from "@/app/api/password/reset/route";
import { clearAuthCookies, createAuthClient } from "@/lib/supabase";

vi.mock("@/lib/supabase");

const auth = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  verifyOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
};
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  for (const method of Object.values(auth)) method.mockReset().mockResolvedValue({ data: {}, error: null });
  auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  vi.mocked(createAuthClient).mockReset().mockResolvedValue(auth as never);
  vi.mocked(clearAuthCookies).mockReset();
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const EMAIL = "ada@example.test";
const PASSWORD = "correct-horse";
const refusal = (code: string, status = 400) => new AuthApiError(`raw text about ${EMAIL}`, status, code);

type Route = (request: Request) => Promise<Response>;
const send = (route: Route, body: unknown, headers = {}) =>
  route(new Request("http://app.test/api/x", { method: "POST", body: JSON.stringify(body), headers }));

const ROUTES: [string, Route, object][] = [
  ["login", login, { email: EMAIL, password: PASSWORD }],
  ["sign up", signUp, { name: "Ada", email: EMAIL, password: PASSWORD }],
  ["resend", resend, { email: EMAIL }],
  ["confirm", confirm, { token: "abc", type: "email" }],
  ["forgot", forgot, { email: EMAIL }],
  ["change password", changePassword, { password: PASSWORD }],
];
const calls = () => Object.values(auth).reduce((n, method) => n + method.mock.calls.length, 0);

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  const { error } = await res.json();
  expect(error.code).toBe(code);
  expect(error.message).not.toContain("raw text");
}

test.each(ROUTES)("%s: works, and is never cached", async (_name, route, body) => {
  const res = await send(route, body);
  expect(res.ok).toBe(true);
  expect(res.headers.get("cache-control")).toBe("no-store");
});

test.each(ROUTES)("%s: refuses other sites, large or broken bodies, and missing setup", async (_name, route, body) => {
  await expectError(await send(route, body, { origin: "https://evil.test" }), 403, "cross_site");
  await expectError(await send(route, { ...body, pad: "x".repeat(5000) }), 400, "invalid_request");
  for (const bad of [null, [], "text", {}]) await expectError(await send(route, bad), 400, "invalid_request");
  expect(calls() - auth.getUser.mock.calls.length).toBe(0);
  vi.mocked(createAuthClient).mockResolvedValue(null);
  await expectError(await send(route, body), 503, "not_configured");
});

test.each(ROUTES)("%s: reports the attempt limit and an unreachable Supabase", async (_name, route, body) => {
  const answer = (error: unknown) => {
    for (const [name, method] of Object.entries(auth)) {
      if (name !== "getUser") method.mockResolvedValue({ data: {}, error });
    }
  };
  answer(refusal("over_request_rate_limit", 429));
  await expectError(await send(route, body), 429, "over_request_rate_limit");
  answer(new AuthRetryableFetchError("raw text", 0));
  await expectError(await send(route, body), 503, "auth_unavailable");
});

test("sign up checks its fields and sends the trimmed name and return address", async () => {
  const good = { name: "  Ada  ", email: ` ${EMAIL} `, password: PASSWORD };
  for (const bad of [
    { name: "   " },
    { name: "x".repeat(81) },
    { email: "ada" },
    { email: "a b@example.test" },
    { password: "short" },
    { password: "é".repeat(37) }, // 74 bytes
    { password: { length: 20 } },
  ]) {
    await expectError(await send(signUp, { ...good, ...bad }), 400, "invalid_request");
  }
  expect(auth.signUp).not.toHaveBeenCalled();

  await send(signUp, good, { host: "studio.test", "x-forwarded-proto": "https" });
  expect(auth.signUp).toHaveBeenCalledWith({
    email: EMAIL,
    password: PASSWORD,
    options: { data: { name: "Ada" }, emailRedirectTo: "https://studio.test" },
  });
});

test("sign up answers the same for new and existing addresses", async () => {
  const body = { name: "Ada", email: EMAIL, password: PASSWORD };
  auth.signUp.mockResolvedValue({ data: { user: {}, session: null }, error: null });
  const fresh = await send(signUp, body);
  auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: refusal("user_already_exists", 422) });
  const existing = await send(signUp, body);
  expect(existing.status).toBe(fresh.status);
  expect(await existing.json()).toEqual(await fresh.json());
});

test.each([["resend", resend, auth.resend], ["forgot", forgot, auth.resetPasswordForEmail]] as const)(
  "%s hides failures that happen only for registered addresses",
  async (_name, route, method) => {
    for (const error of [
      refusal("over_email_send_rate_limit", 429),
      refusal("email_address_not_authorized"),
      refusal("unexpected_failure", 500),
    ]) {
      method.mockResolvedValue({ data: {}, error });
      expect((await send(route, { email: EMAIL })).status).toBe(204);
    }
    expect(log).toHaveBeenCalledTimes(3);
  },
);

test("login tells wrong details from an unconfirmed address", async () => {
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: refusal("invalid_credentials") });
  await expectError(await send(login, { email: EMAIL, password: "x" }), 401, "invalid_credentials");
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: refusal("email_not_confirmed") });
  await expectError(await send(login, { email: EMAIL, password: PASSWORD }), 403, "email_not_confirmed");
});

test("logs never hold an email address or password", async () => {
  for (const [, route, body] of ROUTES) {
    for (const method of Object.values(auth)) method.mockResolvedValue({ data: {}, error: refusal("strange", 500) });
    await send(route, body);
  }
  expect(log).toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/ada@|correct-horse|raw text/);
});

test("confirm accepts only the two kinds of link the emails use", async () => {
  await expectError(await send(confirm, { token: "abc", type: "invite" }), 400, "invalid_request");
  await send(confirm, { token: "abc", type: "recovery" });
  expect(auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: "abc", type: "recovery" });
  auth.verifyOtp.mockResolvedValue({ data: {}, error: refusal("otp_expired", 403) });
  await expectError(await send(confirm, { token: "abc", type: "email" }), 400, "otp_expired");
});

test("a new password needs a session, and ends the other sessions", async () => {
  await send(changePassword, { password: PASSWORD });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "others" });
  auth.updateUser.mockClear();
  auth.getUser.mockResolvedValue({ data: { user: null }, error: refusal("session_not_found", 403) });
  await expectError(await send(changePassword, { password: PASSWORD }), 401, "signed_out");
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test("sign out clears this browser even when Supabase fails", async () => {
  auth.signOut.mockResolvedValue({ error: new AuthRetryableFetchError("down", 0) });
  const out = (headers = {}) => DELETE(new Request("http://app.test/api/session", { method: "DELETE", headers }));
  expect((await out({ origin: "https://evil.test" })).status).toBe(403);
  expect(clearAuthCookies).not.toHaveBeenCalled();
  expect((await out()).status).toBe(204);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(clearAuthCookies).toHaveBeenCalledOnce();
});
