"use client";

import { ArrowRight, ArrowUpRight, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/utils/auth-client";
import { type SocialProvider } from "@/utils/auth-config";
import { Brand, BrandImage } from "../_components/brand";
import { PublicMenu } from "../_components/public-menu";

const providerNames = { google: "Google", apple: "Apple", microsoft: "Microsoft", github: "GitHub" };

export function SignIn({
  providers = [],
  emailEnabled = false,
  localInboxUrl,
  signInFailed = false,
}: {
  providers?: SocialProvider[];
  emailEnabled?: boolean;
  localInboxUrl?: string;
  signInFailed?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(signInFailed ? "This sign-in attempt could not be completed. Request a fresh link or try again." : "");

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    if (!emailEnabled) {
      setError("Sign-in email delivery is unavailable. You can still explore the demo.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await authClient.signIn.magicLink({
        email: email.trim(),
        callbackURL: "/workspace",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/sign-in",
      });
      if (result.error) throw new Error();
      if (sent) setNotice("A fresh link has been sent.");
      setSent(true);
    } catch {
      setError("We couldn’t send the link. Check the address and try again.");
    } finally {
      setPending(false);
    }
  }

  async function signInWith(provider: SocialProvider) {
    setError("");
    setPending(true);
    try {
      const result = await authClient.signIn.social({
        provider,
        callbackURL: "/workspace",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/sign-in",
      });
      if (result.error) throw new Error();
    } catch {
      setError(`Couldn’t sign in with ${providerNames[provider]}. Try again.`);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-content" aria-labelledby="auth-title">
        <header className="auth-header">
          <Brand />
          <Link className="auth-home" href="/">Home <ArrowUpRight size={14} /></Link>
          <PublicMenu />
        </header>
        <div className="auth-form">
          <h1 id="auth-title">{sent ? (localInboxUrl ? "Check Mailpit" : "Check your inbox") : "Sign in"}</h1>
          <form onSubmit={sendLink} key={sent ? "sent" : "email"}>
            {sent ? (
              localInboxUrl ? (
                <>
                  <p className="auth-message">The sign-in link for <strong>{email.trim()}</strong> is in the local Mailpit inbox.</p>
                  <a className="button button-primary button-wide" href={localInboxUrl} target="_blank" rel="noreferrer">Open Mailpit <ArrowUpRight /></a>
                </>
              ) : <p className="auth-message">We sent a sign-in link to <strong>{email.trim()}</strong>. Open the link on this device to continue.</p>
            ) : (
              <label className="field-label">
                Email
                <span className="field-icon"><Mail size={17} /><input type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} /></span>
              </label>
            )}
            <button className={`button button-wide${sent && localInboxUrl ? "" : " button-primary"}`} disabled={pending}>
              {!sent && <ArrowRight />}
              {pending ? "Sending…" : sent ? "Resend Link" : "Send Sign-In Link"}
            </button>
            {sent && <button type="button" className="button button-wide" onClick={() => { setSent(false); setError(""); setNotice(""); }}>Use a Different Email</button>}
          </form>
          {!sent && providers.length > 0 && (
            <div className="auth-providers">
              <p>Continue with</p>
              <div>
                {providers.map((provider) => (
                  <button type="button" key={provider} className="button" disabled={pending} onClick={() => void signInWith(provider)}>{providerNames[provider]}</button>
                ))}
              </div>
            </div>
          )}
          {error && <p role="alert" className="form-error">{error} <Link href="/demo">Explore the demo</Link></p>}
          {notice && <p role="status" className="success-text">{notice}</p>}
        </div>
      </section>
      <div className="auth-art grain" aria-hidden="true">
        <BrandImage type="mark" className="auth-mark" />
        <BrandImage type="wordmark" className="auth-wordmark" />
      </div>
    </main>
  );
}
