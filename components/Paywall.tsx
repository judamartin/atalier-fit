"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountError, callAccount } from "@/lib/account-client";
import { PRICE } from "@/lib/constants";
import type { Viewer } from "@/lib/types";
import { TextButton } from "./AccountForm";
import { Icon } from "./icons";

const CHECK_EVERY_MS = 2000;
const CHECKS = 30;

interface PaywallProps {
  viewer: Viewer;
  /** Null when payments are not set up. */
  payUrl: string | null;
  /** Back from Stripe. Changes the wording only: access depends on the recorded payment. */
  returned: boolean;
}

export function Paywall({ viewer, payUrl, returned }: PaywallProps) {
  const router = useRouter();
  const [checks, setChecks] = useState(0);
  const [error, setError] = useState("");
  const waiting = returned && checks < CHECKS;

  // The page shows the studio by itself once the payment is there.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      router.refresh();
      setChecks(checks + 1);
    }, CHECK_EVERY_MS);
    return () => clearTimeout(timer);
  }, [waiting, checks, router]);

  async function signOut() {
    try {
      await callAccount("DELETE", "/api/session", {});
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof AccountError ? err.message : "Could not sign out. Try again.");
    }
  }

  return (
    <>
      {returned ? (
        <div role="status">
          <h2 className="text-2xl font-medium">{waiting ? "Confirming your payment" : "Not confirmed yet"}</h2>
          <p className="mt-3 leading-relaxed text-muted">
            {waiting
              ? "This usually takes a few seconds. The studio opens by itself."
              : "If you completed the payment, do not pay again. It can take a little longer to reach us."}
          </p>
          {!waiting && (
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
              <TextButton onClick={() => setChecks(0)}>Check again</TextButton>
              <Link href="/" className="text-ink underline underline-offset-4">
                I have not paid
              </Link>
            </p>
          )}
        </div>
      ) : (
        <>
          <h2 className="text-2xl font-medium">Unlock the studio</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Pay {PRICE} once and generate as many looks as you like. No subscription.
          </p>
          {payUrl ? (
            <a
              href={payUrl}
              className="caps mt-6 flex w-full items-center justify-between bg-ink px-6 py-5 text-sm text-canvas"
            >
              Pay {PRICE} <Icon name="arrow" />
            </a>
          ) : (
            <p role="alert" className="mt-6 text-sm text-danger">
              Payments are not available at the moment. Try again later.
            </p>
          )}
          <p className="mt-6 text-sm leading-relaxed text-muted">
            Already paid? Do not pay again: a payment can take a while to reach us.{" "}
            <Link href="/?payment=done" className="text-ink underline underline-offset-4">
              Check my payment
            </Link>
          </p>
        </>
      )}
      <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-3 text-sm text-muted">
        <p className="min-w-0 break-words">Signed in as {viewer.name}</p>
        <TextButton onClick={signOut}>Sign out</TextButton>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );
}
