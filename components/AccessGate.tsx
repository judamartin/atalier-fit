"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "./icons";

export function AccessGate({ configured }: { configured: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get("code");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.ok) return window.location.reload();
      const data = await res.json().catch(() => null);
      setError(data?.error?.message ?? "Could not check the passcode. Try again.");
    } catch {
      setError("Could not reach the studio. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-16 md:px-[7.8%]">
      <h1 className="text-5xl font-semibold tracking-[0.04em] uppercase md:text-7xl">Atelier Fit</h1>
      {configured ? (
        <form onSubmit={submit} className="mt-10 max-w-md">
          <label htmlFor="code" className="text-lg">
            Enter the passcode to open the studio.
          </label>
          <div className="mt-4 flex border border-ink">
            <input
              id="code"
              name="code"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "code-error" : undefined}
              className="min-w-0 flex-1 px-5 py-4 text-lg"
            />
            <button type="submit" disabled={busy} className="caps flex items-center gap-4 bg-ink px-6 text-sm text-canvas disabled:opacity-60">
              Enter <Icon name="arrow" />
            </button>
          </div>
          {error && (
            <p id="code-error" role="alert" className="mt-3 text-sm text-danger">
              {error}
            </p>
          )}
        </form>
      ) : (
        <p className="mt-10 max-w-md text-lg leading-relaxed text-muted">
          The studio is not set up yet. Its owner needs to add the access settings listed in the README.
        </p>
      )}
    </main>
  );
}
