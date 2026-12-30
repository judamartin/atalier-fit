import Stripe from "stripe";
import { beforeEach, expect, test, vi } from "vitest";
import { handleStripeEvent } from "@/supabase/functions/stripe-webhook/handler";

const SECRET = "whsec_test";
const LINK = "plink_ours";
const USER = "11111111-2222-4333-8444-555555555555";

type Row = Record<string, unknown>;
let rows: Map<string, Row>;
let refunds: Map<string, Row>;
let failure: { code: string } | null;
let accounts: string[];

/** Behaves like the two tables: primary keys, foreign key and filters. */
const db = {
  from(table: string) {
    const isPayments = table === "payments";
    const store = isPayments ? rows : refunds;
    const key = isPayments ? "checkout_session_id" : "payment_intent_id";
    // A query runs when awaited, after any number of filters.
    const query = (run: (matches: Row[]) => object) => {
      const filters: [string, unknown][] = [];
      const q = {
        eq: (column: string, value: unknown) => (filters.push([column, value]), q),
        limit: () => q,
        then: (resolve: (result: object) => void) =>
          resolve(
            failure
              ? { data: null, error: failure }
              : run([...store.values()].filter((row) => filters.every(([c, v]) => row[c] === v))),
          ),
      };
      return q;
    };
    return {
      async upsert(row: Row, options: object) {
        expect(options).toEqual({ onConflict: key, ignoreDuplicates: true });
        if (failure) return { error: failure };
        const id = row[key] as string;
        if (store.has(id)) return { error: null };
        if (row.user_id && !accounts.includes(row.user_id as string)) return { error: { code: "23503" } };
        store.set(id, isPayments ? { status: "paid", ...row } : { ...row });
        return { error: null };
      },
      select: () => query((data) => ({ data, error: null })),
      update: (values: Row) =>
        query((matches) => {
          for (const row of matches) Object.assign(row, values);
          return { error: null };
        }),
    };
  },
} as never;

beforeEach(() => {
  rows = new Map();
  refunds = new Map();
  failure = null;
  accounts = [USER];
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const session = (over: Row = {}) => ({
  id: "cs_1",
  client_reference_id: USER,
  payment_status: "paid",
  payment_link: LINK,
  payment_intent: "pi_1",
  amount_total: 99,
  currency: "usd",
  livemode: false,
  ...over,
});

async function send(type: string, object: Row, { secret = SECRET, header = undefined as string | undefined, deps = {} } = {}) {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
  const signature = header ?? (await Stripe.webhooks.generateTestHeaderStringAsync({ payload, secret }));
  const request = new Request("https://fn.test", {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": signature },
  });
  return (await handleStripeEvent(request, { db, signingSecret: SECRET, paymentLinkIds: LINK, ...deps })).status;
}
const complete = (over?: Row) => send("checkout.session.completed", session(over));
const refund = (refunded: boolean) => send("charge.refunded", { payment_intent: "pi_1", refunded });

test("records a payment for the account that made it", async () => {
  expect(await complete()).toBe(200);
  expect(rows.get("cs_1")).toEqual({
    checkout_session_id: "cs_1",
    user_id: USER,
    payment_intent_id: "pi_1",
    amount_total: 99,
    currency: "usd",
    livemode: false,
    status: "paid",
  });
});

test("refuses events that Stripe did not sign", async () => {
  expect(await send("checkout.session.completed", session(), { secret: "whsec_wrong" })).toBe(400);
  expect(await send("checkout.session.completed", session(), { header: "" })).toBe(400);
  const stale = await Stripe.webhooks.generateTestHeaderStringAsync({ payload: "{}", secret: SECRET, timestamp: 1 });
  expect(await send("checkout.session.completed", session(), { header: stale })).toBe(400);
  expect(rows.size).toBe(0);
});

test("fails closed without its settings", async () => {
  for (const deps of [{ signingSecret: undefined }, { signingSecret: "" }, { paymentLinkIds: undefined }, { paymentLinkIds: " , " }]) {
    expect(await send("checkout.session.completed", session(), { deps })).toBe(500);
  }
  expect(rows.size).toBe(0);
});

test("ignores unpaid checkouts, other payment links and other events", async () => {
  expect(await complete({ payment_status: "unpaid" })).toBe(200);
  expect(await complete({ payment_link: "plink_other" })).toBe(200);
  expect(await complete({ payment_link: null })).toBe(200);
  expect(await send("customer.created", { id: "cus_1" })).toBe(200);
  expect(rows.size).toBe(0);
});

test("a delayed payment counts once it succeeds", async () => {
  await complete({ payment_status: "unpaid" });
  expect(await send("checkout.session.async_payment_succeeded", session())).toBe(200);
  expect(rows.get("cs_1")?.status).toBe("paid");
});

test("keeps payments that match no account", async () => {
  await complete({ id: "cs_none", client_reference_id: null });
  await complete({ id: "cs_bad", client_reference_id: "not-an-id" });
  await complete({ id: "cs_gone", client_reference_id: USER.replace("1", "9") });
  expect([...rows.values()].map((r) => r.user_id)).toEqual([null, null, null]);
});

test("only a full refund ends access, and a repeated event does not restore it", async () => {
  await complete();
  expect(await refund(false)).toBe(200);
  expect(rows.get("cs_1")?.status).toBe("paid");
  expect(await refund(true)).toBe(200);
  expect(await complete()).toBe(200);
  expect(rows.size).toBe(1);
  expect(rows.get("cs_1")?.status).toBe("refunded");
});

test("asks Stripe to try again when the database fails", async () => {
  failure = { code: "57P01" };
  expect(await complete()).toBe(500);
  expect(await refund(true)).toBe(500);
});

test("a refund that arrives before its payment still ends access", async () => {
  expect(await refund(true)).toBe(200);
  expect(await complete()).toBe(200);
  expect(rows.get("cs_1")?.status).toBe("refunded");
  // Paying again later unlocks the account as usual.
  await complete({ id: "cs_2", payment_intent: "pi_2" });
  expect(rows.get("cs_2")?.status).toBe("paid");
});

test("an early partial refund changes nothing", async () => {
  await refund(false);
  await complete();
  expect(rows.get("cs_1")?.status).toBe("paid");
});

test("accepts several payment links and logs payments through unknown ones", async () => {
  const deps = { paymentLinkIds: `plink_new, ${LINK}` };
  await send("checkout.session.completed", session(), { deps });
  await send("checkout.session.completed", session({ id: "cs_2", payment_intent: "pi_2", payment_link: "plink_new" }), { deps });
  expect([...rows.keys()]).toEqual(["cs_1", "cs_2"]);

  vi.mocked(console.error).mockClear();
  await send("checkout.session.completed", session({ id: "cs_3", payment_link: "plink_old" }), { deps });
  expect(rows.has("cs_3")).toBe(false);
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining("not in STRIPE_PAYMENT_LINK_ID"), "plink_old", "cs_3");
});

test("logs a second payment by the same account, but not a repeated event", async () => {
  await complete();
  await complete();
  expect(console.error).not.toHaveBeenCalled();
  await complete({ id: "cs_2", payment_intent: "pi_2" });
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining("more than once"), "cs_1, cs_2");
});
