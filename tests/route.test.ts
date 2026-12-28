import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/try-on/route";
import { SESSION_COOKIE, createSession } from "@/lib/auth";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("N8N_WEBHOOK_URL", "https://mock.test/hook");
  vi.stubEnv("N8N_WEBHOOK_SECRET", "shared-secret");
  vi.stubEnv("ACCESS_CODE", "correct-horse-battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  fetchMock.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const MAGIC: Record<string, string> = {
  "image/png": "\x89PNG\r\n\x1a\n",
  "image/jpeg": "\xff\xd8\xff",
  "image/webp": "RIFF\0\0\0\0WEBP",
};
function image(type = "image/png", size = 16, magic = MAGIC[type] ?? "") {
  const bytes = new Uint8Array(size);
  bytes.set([...magic].map((c) => c.charCodeAt(0)));
  return new File([bytes], "Jane Doe.png", { type });
}

const signedIn = () => ({ cookie: `other=1; ${SESSION_COOKIE}=${createSession()}` });

function request(
  fields: Record<string, File | string>,
  signal?: AbortSignal,
  headers: Record<string, string> = signedIn(),
) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  return new Request("http://app.test/api/try-on", { method: "POST", body, signal, headers });
}
const both = () => ({ image1: image(), image2: image("image/webp") });

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  const { error } = await res.json();
  expect(error.code).toBe(code);
  expect(error.message).toBeTruthy();
}

/** Upstream that never answers until its signal aborts. */
const hang = () =>
  fetchMock.mockImplementation(
    (_url, init) =>
      new Promise((_, reject) => {
        const s = init!.signal!;
        if (s.aborted) return reject(s.reason);
        s.addEventListener("abort", () => reject(s.reason));
      }),
  );

test("rejects invalid uploads without calling the webhook", async () => {
  await expectError(await POST(request({ image1: image() })), 400, "missing_file");
  await expectError(await POST(request({ ...both(), image1: "text" })), 400, "missing_file");
  await expectError(await POST(request({ ...both(), image2: image("image/gif") })), 415, "unsupported_type");
  await expectError(
    await POST(request({ ...both(), image1: image("image/png", 15 * 1024 * 1024 + 1) })),
    413,
    "file_too_large",
  );
  const notForm = new Request("http://app.test", { method: "POST", body: "hi", headers: signedIn() });
  await expectError(await POST(notForm), 400, "invalid_form");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("forwards only image1 and image2, to the configured URL", async () => {
  fetchMock.mockResolvedValue(new Response("img", { headers: { "content-type": "image/png" } }));
  await POST(request({ ...both(), webhookUrl: "http://evil.test", extra: "1" }));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://mock.test/hook");
  expect(init!.headers).toEqual({ "X-Atelier-Secret": "shared-secret" });
  expect(init!.redirect).toBe("manual");
  const sent = init!.body as FormData;
  expect([...sent.keys()]).toEqual(["image1", "image2"]);
  expect((sent.get("image1") as File).name).toBe("person.png");
  expect((sent.get("image2") as File).name).toBe("garment.webp");
  expect((sent.get("image2") as File).type).toBe("image/webp");
});

test("streams the image back before upstream has finished", async () => {
  let push!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (push = c) });
  fetchMock.mockResolvedValue(new Response(body, { headers: { "content-type": "image/webp; x=1" } }));
  const res = await POST(request(both()));
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/webp");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  const reader = res.body!.getReader();
  push.enqueue(new Uint8Array([1, 2]));
  expect((await reader.read()).value).toEqual(new Uint8Array([1, 2]));
  push.close();
  expect((await reader.read()).done).toBe(true);
});

test("maps bad upstream replies to safe errors", async () => {
  fetchMock.mockResolvedValueOnce(new Response("secret trace", { status: 500 }));
  const res = await POST(request(both()));
  expect(await res.clone().text()).not.toContain("secret");
  await expectError(res, 502, "upstream_error");

  fetchMock.mockResolvedValueOnce(Response.json({ ok: true }));
  await expectError(await POST(request(both())), 502, "not_an_image");

  fetchMock.mockResolvedValueOnce(new Response(null, { headers: { "content-type": "image/png" } }));
  await expectError(await POST(request(both())), 502, "empty_image");

  fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
  await expectError(await POST(request(both())), 502, "unreachable");
});

test("times out after 120 seconds", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort("late"));
  hang();
  await expectError(await POST(request(both())), 504, "timeout");
  expect(timeout).toHaveBeenCalledWith(120_000);
});

test("a client disconnect aborts the webhook call", async () => {
  hang();
  const ctl = new AbortController();
  const pending = POST(request(both(), ctl.signal));
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
  ctl.abort();
  await expectError(await pending, 499, "cancelled");
  expect(fetchMock.mock.calls[0][1]!.signal!.aborted).toBe(true);
});

test("refuses anyone without a valid session, before touching the upload", async () => {
  await expectError(await POST(request(both(), undefined, {})), 401, "signed_out");
  const forged = { cookie: `${SESSION_COOKIE}=9999999999.forged` };
  await expectError(await POST(request(both(), undefined, forged)), 401, "signed_out");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("refuses requests driven by another site", async () => {
  for (const extra of [
    { origin: "https://evil.test" },
    { origin: "null" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
  ] as Record<string, string>[]) {
    await expectError(await POST(request(both(), undefined, { ...signedIn(), ...extra })), 403, "cross_site");
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test("refuses files whose content does not match their label", async () => {
  const html = image("image/png", 32, "<script>");
  await expectError(await POST(request({ ...both(), image1: html })), 415, "unsupported_type");
  const swapped = image("image/png", 32, MAGIC["image/jpeg"]);
  await expectError(await POST(request({ ...both(), image1: swapped })), 415, "unsupported_type");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("stops reading an oversized body that declares no length", async () => {
  let pulled = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      pulled++;
      c.enqueue(new Uint8Array(1024 * 1024));
    },
  });
  const req = new Request("http://app.test/api/try-on", {
    method: "POST",
    body,
    headers: { ...signedIn(), "content-type": "multipart/form-data; boundary=x" },
    duplex: "half",
  } as RequestInit);
  await expectError(await POST(req), 413, "body_too_large");
  expect(pulled).toBeLessThan(40);
});

test("fails closed when the webhook is missing or not https", async () => {
  for (const url of ["", "not a url", "http://mock.test/hook", "file:///etc/passwd"]) {
    vi.stubEnv("N8N_WEBHOOK_URL", url);
    await expectError(await POST(request(both())), 503, "not_configured");
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test("does not follow webhook redirects", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.test" } }));
  await expectError(await POST(request(both())), 502, "upstream_error");
  expect(fetchMock).toHaveBeenCalledOnce();
});

test("without a passcode, only a local development server is open", async () => {
  fetchMock.mockImplementation(async () => new Response("img", { headers: { "content-type": "image/png" } }));
  const from = (host: string) => POST(request(both(), undefined, { host }));
  vi.stubEnv("ACCESS_CODE", "");
  expect((await from("localhost:3000")).status).toBe(401);
  vi.stubEnv("NODE_ENV", "production");
  expect((await from("localhost:3000")).status).toBe(401);
  vi.stubEnv("NODE_ENV", "development");
  expect((await from("localhost:3000")).status).toBe(200);
  expect((await from("evil.test")).status).toBe(401);
  vi.stubEnv("ACCESS_CODE", "short");
  expect((await from("localhost:3000")).status).toBe(401);
});

test("PUBLIC_ACCESS opens a deployment only when it is exactly true", async () => {
  fetchMock.mockImplementation(async () => new Response("img", { headers: { "content-type": "image/png" } }));
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ACCESS_CODE", "");
  vi.stubEnv("SESSION_SECRET", "");
  const send = (headers = {}) => POST(request(both(), undefined, { host: "app.test", ...headers }));
  for (const value of ["", "false", "0", "yes"]) {
    vi.stubEnv("PUBLIC_ACCESS", value);
    expect((await send()).status).toBe(401);
  }
  vi.stubEnv("PUBLIC_ACCESS", "true");
  expect((await send()).status).toBe(200);
  expect((await send({ origin: "https://evil.test" })).status).toBe(403);
});
