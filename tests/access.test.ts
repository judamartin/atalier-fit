import { afterEach, expect, test, vi } from "vitest";
import { hasPaid, paymentLink } from "@/lib/access";
import { createDbClient } from "@/lib/supabase";

vi.mock("@/lib/supabase");
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function answerWith(result: object) {
  const query = { select: vi.fn(), eq: vi.fn(), in: vi.fn(), limit: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.in.mockReturnValue(query);
  vi.mocked(createDbClient).mockResolvedValue({ from: () => query } as never);
  return query;
}

test("access needs a paid payment of this account", async () => {
  const query = answerWith({ data: [{ checkout_session_id: "cs_1" }], error: null });
  expect(await hasPaid("u1")).toBe(true);
  expect(query.eq.mock.calls).toEqual([["user_id", "u1"], ["status", "paid"]]);
  answerWith({ data: [], error: null });
  expect(await hasPaid("u1")).toBe(false);
});

test("sandbox payments count only with a sandbox link, and never in production", async () => {
  const modes = async (link: string, vercelEnv: string) => {
    vi.stubEnv("STRIPE_PAYMENT_LINK_URL", link);
    vi.stubEnv("VERCEL_ENV", vercelEnv);
    const query = answerWith({ data: [], error: null });
    await hasPaid("u1");
    return query.in.mock.calls;
  };
  const sandbox = "https://buy.stripe.com/test_abc";
  const live = "https://buy.stripe.com/abc";
  expect(await modes(sandbox, "")).toEqual([["livemode", [true, false]]]);
  expect(await modes(sandbox, "preview")).toEqual([["livemode", [true, false]]]);
  expect(await modes(sandbox, "production")).toEqual([["livemode", [true]]]);
  expect(await modes(live, "production")).toEqual([["livemode", [true]]]);
  expect(await modes(live, "")).toEqual([["livemode", [true]]]);
  expect(await modes("", "")).toEqual([["livemode", [true]]]);
});

test("a sandbox link is not offered in production", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("STRIPE_PAYMENT_LINK_URL", "https://buy.stripe.com/test_abc");
  expect(paymentLink("u1")).toBeNull();
  vi.stubEnv("STRIPE_PAYMENT_LINK_URL", "https://buy.stripe.com/abc");
  expect(paymentLink("u1")).toBe("https://buy.stripe.com/abc?client_reference_id=u1");
});

test("a failed check is never a yes", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  answerWith({ data: null, error: { code: "PGRST000" } });
  expect(await hasPaid("u1")).toBeNull();
  vi.mocked(createDbClient).mockResolvedValue(null);
  expect(await hasPaid("u1")).toBeNull();
});

test("the payment link carries the account and must be https", () => {
  vi.stubEnv("STRIPE_PAYMENT_LINK_URL", "https://buy.stripe.com/test_abc");
  expect(paymentLink("u1")).toBe("https://buy.stripe.com/test_abc?client_reference_id=u1");
  for (const bad of ["", "nonsense", "http://buy.stripe.com/x", "javascript:alert(1)"]) {
    vi.stubEnv("STRIPE_PAYMENT_LINK_URL", bad);
    expect(paymentLink("u1")).toBeNull();
  }
});
