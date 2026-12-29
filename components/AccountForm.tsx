"use client";

import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { AccountError } from "@/lib/account-client";
import { Icon } from "./icons";

export function AccountFrame({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-16 md:px-[7.8%]">
      <h1 className="text-5xl font-semibold tracking-[0.04em] uppercase md:text-7xl">Atelier Fit</h1>
      <div className="mt-10 max-w-md">{children}</div>
    </main>
  );
}

export function Field({ label, name, hint, ...input }: { label: string; name: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="text-sm">
        {label}
      </label>
      <input
        id={name}
        name={name}
        required
        aria-describedby={hint ? `${name}-hint` : undefined}
        className="mt-2 w-full border border-ink px-5 py-4 text-lg"
        {...input}
      />
      {hint && (
        <p id={`${name}-hint`} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

interface AccountFormProps {
  title: string;
  intro?: ReactNode;
  submitLabel: string;
  children?: ReactNode;
  onSubmit: (fields: Record<string, string>) => Promise<void>;
  /** Extra help for a failure, by its code. */
  helpFor?: (code: string | undefined) => ReactNode;
}

export function AccountForm({ title, intro, submitLabel, children, onSubmit, helpFor }: AccountFormProps) {
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(fields);
    } catch (err) {
      setError(err instanceof AccountError ? err : new AccountError("Something went wrong. Try again."));
    }
    setBusy(false);
  }

  return (
    // `post` keeps passwords out of the address if the form is sent before the script has loaded.
    <form method="post" onSubmit={submit}>
      <h2 className="text-2xl font-medium">{title}</h2>
      {intro && <p className="mt-3 leading-relaxed text-muted">{intro}</p>}
      <div className="mt-6 grid gap-5">{children}</div>
      {error && (
        <div role="alert" className="mt-5 text-sm text-danger">
          <p>{error.message}</p>
          {helpFor?.(error.code)}
        </div>
      )}
      <button
        type="submit"
        disabled={busy}
        className="caps mt-6 flex w-full items-center justify-between bg-ink px-6 py-5 text-sm text-canvas disabled:opacity-60"
      >
        {submitLabel} <Icon name="arrow" />
      </button>
    </form>
  );
}

export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-left text-ink underline underline-offset-4">
      {children}
    </button>
  );
}
