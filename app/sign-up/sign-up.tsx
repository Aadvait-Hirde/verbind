"use client";

import { ArrowRight, ArrowUpRight, Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/utils/auth-client";
import { type SocialProvider } from "@/utils/auth-config";
import { Brand, BrandImage } from "../_components/brand";
import { PublicMenu } from "../_components/public-menu";

const providerNames = { google: "Google", apple: "Apple", microsoft: "Microsoft", github: "GitHub" };

export function SignUp({
  providers = [],
  emailEnabled = false,
  localInboxUrl,
  signUpFailed = false,
}: {
  providers?: SocialProvider[];
  emailEnabled?: boolean;
  localInboxUrl?: string;
  signUpFailed?: boolean;
}) {
  const router = useRouter();
  const [method, setMethod] = useState<"password" | "magic">("password");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(signUpFailed ? "We couldn’t complete your sign-up. Please try again." : "");

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setPending(true);
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: "/onboarding",
      });
      if (result.error) {
        setError(result.error.message || "Could not create your account. Try a different email.");
        return;
      }
      router.push("/onboarding");
      router.refresh();
    } catch {
      setError("Could not create your account. Check your details and try again.");
    } finally {
      setPending(false);
    }
  }

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    if (!emailEnabled) {
      setError("Magic link email delivery is not configured yet. Create an account with a password instead.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await authClient.signIn.magicLink({
        email: email.trim(),
        name: name.trim() || undefined,
        callbackURL: "/workspace",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/sign-up",
      });
      if (result.error) throw new Error(result.error.message);
      if (sent) setNotice("A fresh sign-up link has been sent.");
      setSent(true);
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : "We couldn’t send the link. Check your email and try again.");
    } finally {
      setPending(false);
    }
  }

  async function signUpWith(provider: SocialProvider) {
    setError("");
    setPending(true);
    try {
      const result = await authClient.signIn.social({
        provider,
        callbackURL: "/workspace",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/sign-up",
      });
      if (result.error) throw new Error();
    } catch {
      setError(`Couldn’t continue with ${providerNames[provider]}. Try again.`);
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
          <h1 id="auth-title">
            {sent ? (localInboxUrl ? "Check Mailpit" : "Check Your Inbox") : "Create Account"}
          </h1>

          {!sent && emailEnabled && (
            <div className="auth-mode-switch" role="tablist" aria-label="Sign up method">
              <button
                type="button"
                role="tab"
                aria-selected={method === "password"}
                onClick={() => { setMethod("password"); setError(""); }}
              >
                Password
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={method === "magic"}
                onClick={() => { setMethod("magic"); setError(""); }}
              >
                Magic Link
              </button>
            </div>
          )}

          {sent ? (
            <form onSubmit={sendMagicLink}>
              {localInboxUrl ? (
                <>
                  <p className="auth-message">The verification link for <strong>{email.trim()}</strong> is in the local Mailpit inbox.</p>
                  <a className="button button-primary button-wide" href={localInboxUrl} target="_blank" rel="noreferrer">Open Mailpit <ArrowUpRight /></a>
                </>
              ) : (
                <p className="auth-message">We sent a sign-up link to <strong>{email.trim()}</strong>. Open it on this device to create your workspace.</p>
              )}
              <button className={`button button-wide${localInboxUrl ? "" : " button-primary"}`} disabled={pending}>
                {pending ? "Sending…" : "Resend Link"}
              </button>
              <button type="button" className="button button-wide" onClick={() => { setSent(false); setError(""); setNotice(""); }}>
                Use A Different Email
              </button>
            </form>
          ) : method === "password" ? (
            <form onSubmit={createAccount}>
              <label className="field-label">
                Full Name
                <span className="field-icon">
                  <User size={16} aria-hidden="true" />
                  <input type="text" autoComplete="name" required maxLength={80} placeholder="Maya Chen" value={name} onChange={(event) => setName(event.target.value)} />
                </span>
              </label>
              <label className="field-label">
                Work Email
                <span className="field-icon">
                  <Mail size={16} aria-hidden="true" />
                  <input type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
                </span>
              </label>
              <label className="field-label">
                Password
                <span className="field-icon">
                  <Lock size={16} aria-hidden="true" />
                  <input type="password" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} />
                </span>
              </label>
              <button className="button button-primary button-wide" disabled={pending}>
                {pending ? "Creating Account…" : <>Create Account <ArrowRight /></>}
              </button>
            </form>
          ) : (
            <form onSubmit={sendMagicLink}>
              <label className="field-label">
                Full Name
                <span className="field-icon">
                  <User size={16} aria-hidden="true" />
                  <input type="text" autoComplete="name" required maxLength={80} placeholder="Maya Chen" value={name} onChange={(event) => setName(event.target.value)} />
                </span>
              </label>
              <label className="field-label">
                Work Email
                <span className="field-icon">
                  <Mail size={16} aria-hidden="true" />
                  <input type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
                </span>
              </label>
              <button className="button button-primary button-wide" disabled={pending}>
                {pending ? "Sending…" : <>Send Sign-Up Link <ArrowRight /></>}
              </button>
            </form>
          )}

          {!sent && providers.length > 0 && (
            <div className="auth-providers">
              <p>Or continue with</p>
              <div>
                {providers.map((provider) => (
                  <button type="button" key={provider} className="button" disabled={pending} onClick={() => void signUpWith(provider)}>
                    {providerNames[provider]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p role="alert" className="form-error">{error} <Link href="/demo">Explore the demo</Link></p>}
          {notice && <p role="status" className="success-text">{notice}</p>}

          <p className="auth-alt-link">
            Already have an account? <Link href="/sign-in">Sign In</Link>
          </p>
        </div>
      </section>

      <div className="auth-art grain" aria-hidden="true">
        <BrandImage type="mark" className="auth-mark" />
        <BrandImage type="wordmark" className="auth-wordmark" />
      </div>
    </main>
  );
}
