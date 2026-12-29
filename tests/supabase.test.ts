import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { authConfigured, createAuthClient, createDbClient } from "@/lib/supabase";

vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn(() => ({ auth: {} })) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

beforeEach(() => {
  vi.mocked(createServerClient).mockClear();
  vi.stubEnv("SUPABASE_URL", "https://project.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  vi.stubEnv("VERCEL", "");
});
afterEach(() => vi.unstubAllEnvs());

test("fails closed when settings are missing or unsafe", async () => {
  expect(authConfigured()).toBe(true);
  for (const [name, value] of [
    ["SUPABASE_URL", ""],
    ["SUPABASE_URL", "not a url"],
    ["SUPABASE_URL", "http://project.test"],
    ["SUPABASE_PUBLISHABLE_KEY", ""],
    ["SUPABASE_PUBLISHABLE_KEY", "sb_secret_x"],
  ]) {
    vi.stubEnv("SUPABASE_URL", "https://project.test");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
    vi.stubEnv(name, value);
    expect(authConfigured()).toBe(false);
    expect(await createAuthClient(new Headers())).toBeNull();
    expect(await createDbClient()).toBeNull();
  }
});

test("the session cookie cannot be read by scripts", async () => {
  await createDbClient();
  const options = vi.mocked(createServerClient).mock.calls[0][2];
  expect(options.cookieOptions).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
});

test("the secret key is used only for auth on Vercel, never for the database", async () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
  const last = () => vi.mocked(createServerClient).mock.lastCall!;
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
  await createAuthClient(headers); // not on Vercel: the header could be forged
  expect(last()[1]).toBe("sb_publishable_x");
  vi.stubEnv("VERCEL", "1");
  await createAuthClient(headers);
  expect(last()[1]).toBe("sb_secret_x");
  expect(last()[2].global?.headers).toEqual({ "Sb-Forwarded-For": "203.0.113.7" });
  await createDbClient();
  expect(last()[1]).toBe("sb_publishable_x");
});
