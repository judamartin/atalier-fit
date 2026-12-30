export class AccountError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

/** Calls one of the account routes. Rejects with a message that can be shown as is. */
export async function callAccount(method: "POST" | "PUT" | "DELETE", path: string, body: object): Promise<{ signedIn?: boolean }> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AccountError("Could not reach the studio. Check your connection and try again.");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data ?? {};
  throw new AccountError(data?.error?.message ?? "Something went wrong. Try again.", data?.error?.code);
}
