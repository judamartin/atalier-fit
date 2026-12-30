"use client";

import { useState } from "react";
import { callAccount } from "@/lib/account-client";
import { PRICE } from "@/lib/constants";
import { MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { AccountForm, AccountFrame, Field, TextButton } from "./AccountForm";

type View = "login" | "signup" | "forgot" | "confirm-sent" | "reset-sent";

export function AuthGate() {
  const [view, setView] = useState<View>("login");
  const [email, setEmail] = useState("");
  const [resent, setResent] = useState(false);

  const emailField = (
    <Field
      label="Email"
      name="email"
      type="email"
      autoComplete="email"
      maxLength={254}
      value={email}
      onChange={(e) => setEmail(e.target.value)}
    />
  );
  const backToLogin = <TextButton onClick={() => setView("login")}>Back to log in</TextButton>;

  async function resend() {
    setResent(false);
    await callAccount("POST", "/api/account/resend", { email });
    setResent(true);
  }

  return (
    <AccountFrame>
      {view === "login" && (
        <>
          <AccountForm
            key="login"
            title="Log in"
            submitLabel="Log in"
            onSubmit={async ({ password }) => {
              await callAccount("POST", "/api/session", { email, password });
              window.location.reload();
            }}
            helpFor={(code) =>
              code === "email_not_confirmed" && (
                <p className="mt-2">
                  <TextButton onClick={() => setView("confirm-sent")}>I need a new link</TextButton>
                </p>
              )
            }
          >
            {emailField}
            <Field label="Password" name="password" type="password" autoComplete="current-password" />
          </AccountForm>
          <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-3 text-sm">
            <TextButton onClick={() => setView("signup")}>Create an account</TextButton>
            <TextButton onClick={() => setView("forgot")}>Forgot password?</TextButton>
          </div>
        </>
      )}

      {view === "signup" && (
        <>
          <AccountForm
            key="signup"
            title="Create an account"
            intro={`Using the studio costs ${PRICE}, paid once after you confirm your email.`}
            submitLabel="Sign up"
            onSubmit={async ({ name, password }) => {
              const { signedIn } = await callAccount("POST", "/api/account", { name, email, password });
              if (signedIn) return window.location.reload();
              setResent(false);
              setView("confirm-sent");
            }}
          >
            <Field label="Name" name="name" autoComplete="name" maxLength={MAX_NAME_LENGTH} autoFocus />
            {emailField}
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            />
          </AccountForm>
          <p className="mt-6 text-sm text-muted">
            Already have an account? <TextButton onClick={() => setView("login")}>Log in</TextButton>
          </p>
        </>
      )}

      {view === "forgot" && (
        <>
          <AccountForm
            key="forgot"
            title="Forgot password"
            intro="Enter your email address and we will send you a link for choosing a new password."
            submitLabel="Send link"
            onSubmit={async () => {
              await callAccount("POST", "/api/password/reset", { email });
              setView("reset-sent");
            }}
          >
            {emailField}
          </AccountForm>
          <p className="mt-6 text-sm">{backToLogin}</p>
        </>
      )}

      {view === "confirm-sent" && (
        <>
          <AccountForm
            key="confirm-sent"
            title="Confirm your email"
            intro={
              <>
                Open the link we emailed to <span className="break-words text-ink">{email}</span> to finish creating your
                account. No email? You may already have an account, so try logging in, or send the link again.
              </>
            }
            submitLabel="Send it again"
            onSubmit={resend}
          />
          <p role="status" className="mt-3 text-sm text-muted">
            {resent && "Sent. It can take a few minutes to arrive."}
          </p>
          <p className="mt-6 text-sm">{backToLogin}</p>
        </>
      )}

      {view === "reset-sent" && (
        <div role="status">
          <h2 className="text-2xl font-medium">Check your email</h2>
          <p className="mt-3 mb-6 leading-relaxed text-muted">
            If <span className="break-words text-ink">{email}</span> has an account, a link for choosing a new password is
            on its way.
          </p>
          <p className="text-sm">{backToLogin}</p>
        </div>
      )}
    </AccountFrame>
  );
}
