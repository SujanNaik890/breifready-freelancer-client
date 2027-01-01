"use client";
import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import "./i18n";

import {
  ShieldCheck,
  LockKeyhole,
  LogOut,
  FileSearch,
  BriefcaseBusiness,
  LaptopMinimal,
  Video,
  Languages,
  ClipboardCheck,
  KeyRound,
} from "lucide-react";
const Board = lazy(() => import("./board"));
const Practice = lazy(() => import("./practice"));
const choices = [
  {
    role: "Client",
    icon: BriefcaseBusiness,
    summary: "Post a brief, compare proposals and review each delivery.",
    link: "/client",
  },
  {
    role: "Freelancer",
    icon: LaptopMinimal,
    summary: "Find projects, send a quote and show your work live.",
    link: "/freelancer",
  },
];
const resetHelp =
  "https://help.openai.com/en/articles/4936828-resetting-or-changing-your-chatgpt-password";
function AuthForm({ role, session, initial = "login", close }) {
  const [mode, set] = useState(initial),
    [result, save] = useState(null),
    [name, user] = useState(session?.user || ""),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  const form = useRef(null);
  const change = (n) => {
    form.current?.reset();
    warn("");
    save(null);
    set(n);
  };
  const done = result?.recovery;
  const otp = result?.ticket || result?.challenge;
  const title = done
    ? "Save your recovery key"
    : result?.ticket
      ? "Set up your authenticator"
      : otp
        ? "Verify your sign-in"
        : {
            login: role + " sign in",
            register: "Create a " + role.toLowerCase() + " account",
            reset: "Reset your password",
            change: "Change password",
          }[mode];
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    lock(true);
    warn("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch("/" + (result?.ticket ? "verify" : mode), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...data,
          role,
          user: name.trim().toLowerCase(),
          ticket: result?.ticket,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok)
        throw Error(out.message || "The request failed. Please try again.");
      if (out.ok) location.reload();
      else save(out);
    } catch (err) {
      warn(err.message);
    } finally {
      lock(false);
    }
  }
  return (
    <form ref={form} key={mode} className="stack identity" onSubmit={submit}>
      <h2>{title}</h2>
      {done ? (
        <>
          <p>
            {result.reset
              ? "Password updated. All sessions have ended. Your previous recovery key has expired."
              : "Authenticator verified."}{" "}
            Save this single-use key privately before continuing. You’ll need it
            if you forget your password.
          </p>
          <code>{result.recovery}</code>
          <button
            type="button"
            className="primary"
            onClick={() => location.replace("/" + role.toLowerCase())}
          >
            {result.reset ? "Return to sign in" : "Enter workspace"}
          </button>
        </>
      ) : (
        <>
          {mode !== "change" && (
            <label>
              Username
              <input
                name="user"
                autoComplete="username"
                required
                minLength={3}
                maxLength={30}
                value={name}
                readOnly={!!otp}
                onChange={(e) => user(e.target.value)}
              />
            </label>
          )}
          {mode === "reset" && (
            <>
              <p>
                Enter the private recovery key you saved during setup. Keep your
                authenticator for the next sign-in.
              </p>
              <label>
                Recovery key
                <input
                  name="recovery"
                  required
                  autoComplete="off"
                  type="password"
                />
              </label>
            </>
          )}
          {!result?.ticket && mode !== "reset" && (
            <label className={otp ? "br-hidden" : ""}>
              {mode === "change"
                ? "Current password"
                : mode === "register"
                  ? "Password · 12 characters minimum"
                  : "Password"}
              <input
                name="password"
                required
                type="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                maxLength={120}
                minLength={mode === "register" ? 12 : 10}
              />
            </label>
          )}
          {["change", "reset"].includes(mode) && (
            <label>
              New password · 12 characters minimum
              <input
                name="newPassword"
                type="password"
                required
                autoComplete="new-password"
                minLength={12}
                maxLength={120}
              />
            </label>
          )}
          {mode !== "login" && !otp && (
            <label>
              Confirm password
              <input
                type="password"
                name="confirm"
                required
                autoComplete="new-password"
                minLength={12}
                maxLength={120}
              />
            </label>
          )}
          {result?.ticket && (
            <>
              <p>
                Scan with an authenticator app within 10 minutes. Keep the QR
                code private.
              </p>
              <img
                src={result.qr}
                width="188"
                height="188"
                alt="Authenticator setup QR code"
              />
              <details>
                <summary>Enter setup key manually</summary>
                <code>{result.secret}</code>
              </details>
            </>
          )}
          {otp && (
            <label>
              Six-digit authenticator code
              <input
                name="code"
                required
                pattern="[0-9]{6}"
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
              />
            </label>
          )}
          {mode === "register" && !otp && (
            <small>
              Use a unique password. An authenticator app is required to verify
              this account.
            </small>
          )}
          {error && (
            <div className="warning" role="alert">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? "Checking…"
              : otp
                ? "Verify code"
                : mode === "login"
                  ? "Sign in"
                  : mode === "register"
                    ? "Set up verification"
                    : "Update password"}
          </button>
          <div className="between wrap">
            {mode === "change" ? (
              <button type="button" className="link" onClick={close}>
                Cancel
              </button>
            ) : mode === "login" && !otp ? (
              <>
                <button
                  type="button"
                  className="link"
                  onClick={() => change("register")}
                >
                  Create account
                </button>
                <button
                  type="button"
                  className="link"
                  onClick={() => change("reset")}
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                className="link"
                onClick={() => change("login")}
              >
                Back to sign in
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
export default function Portal({ role, local = false, provider }) {
  const [session, set] = useState(null),
    [failure, error] = useState(false),
    [entered, enter] = useState(false),
    [practice, demo] = useState(false),
    [security, manage] = useState(false);
  useEffect(() => {
    if (local)
      fetch("/session", { cache: "no-store" })
        .then((r) => r.json())
        .then((x) => {
          window.briefReadyLocalModel = !!x.user && x.model;
          set(x);
        })
        .catch(() => error(true));
  }, [local]);
  const current = choices.find((c) => c.role === role);
  const active =
    role && (local ? session?.user && session.role === role : provider?.name);
  const exit = async () => {
    await fetch("/logout", { method: "POST" });
    sessionStorage.removeItem("brRole");
    localStorage.removeItem("brPrefs");
    location.replace("/");
  };
  const logo = (
    <a href="/" className="br-brand">
      <img src="/favicon.svg" width="36" height="36" alt="" />
      BriefReady
    </a>
  );
  const bar = (
    <div className="br-nav">
      <div className="br-container between">
        {logo}
        <div className="row wrap">
          {role ? (
            <>
              {active && (
                <span className="br-id">
                  <ShieldCheck />
                  {local ? session.user : provider.name}
                </span>
              )}
              {active && local && (
                <button className="alt" onClick={() => manage(true)}>
                  <KeyRound />
                  Password
                </button>
              )}
              {local && session?.user ? (
                <button className="alt" onClick={exit}>
                  <LogOut />
                  Sign out
                </button>
              ) : !local && active ? (
                <a href={provider.signOut} target="_top" className="alt">
                  <LogOut />
                  Sign out
                </a>
              ) : (
                <a href="/" className="link">
                  Switch portal
                </a>
              )}
            </>
          ) : (
            <>
              <button className="link" onClick={() => demo("analyzer")}>
                <FileSearch />
                Try brief analyzer
              </button>
              {(!local || session?.user) && (
                <button className="alt" onClick={() => demo("demo")}>
                  Practice workspace
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
  const spinner = (
    <div className="br-container br-loading">Opening BriefReady…</div>
  );
  if (practice)
    return (
      <Suspense fallback={spinner}>
        {practice === "demo" ? (
          <Practice local={local} />
        ) : (
          <>
            <div className="br-container between">
              {logo}
              <button className="alt" onClick={() => demo(false)}>
                Close analyzer
              </button>
            </div>
            <Board guest />
          </>
        )}
      </Suspense>
    );
  if (!role)
    return (
      <div className="br-home">
        {bar}
        <div className="br-container">
          <div className="br-horizon">
            <div>
              <div className="br-kicker">Project workspace</div>
              <h1>
                Choose your
                <br />
                workspace
              </h1>
              <p>
                From the first brief to final delivery, work together in your
                own language.
              </p>
            </div>
          </div>
          <div className="br-choices">
            {choices.map(({ role, summary, link, icon: Icon }, i) => (
              <a
                href={link}
                className={"br-choice " + (i ? "br-green" : "")}
                key={role}
              >
                <span className="br-piece">
                  <Icon />
                </span>
                <h2>I'm a {role.toLowerCase()}</h2>
                <p>{summary}</p>
                <span className="br-action">
                  {session?.role === role
                    ? "Open " + role.toLowerCase() + " workspace"
                    : role + " login"}
                </span>
              </a>
            ))}
          </div>
          <div className="br-strip">
            <span>
              <Languages />
              Multilingual briefs
            </span>
            <a className="link" href="/meeting-test">
              <Video />
              Test meeting
            </a>
            <span>
              <ClipboardCheck />
              Delivery tracking
            </span>
          </div>
        </div>
      </div>
    );
  if (failure)
    return (
      <div className="br-container">
        Cannot reach the local server.{" "}
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    );
  if (local && !session) return spinner;
  if (active && !security && (local || entered))
    return (
      <>
        {bar}
        <Suspense fallback={spinner}>
          <Board role={role} local={local} />
        </Suspense>
      </>
    );
  return (
    <>
      {bar}
      <div className="br-gate br-container">
        <div className="br-cover">
          <span className="br-piece">
            <current.icon />
          </span>
          <h1>{role} portal</h1>
          <p>{current.summary}</p>
        </div>
        <div className="br-login">
          {local ? (
            session?.user && !security ? (
              <div className="stack">
                <h2>You're signed in as a {session.role.toLowerCase()}</h2>
                <p>Sign out before accessing another account.</p>
                <a className="primary" href={"/" + session.role.toLowerCase()}>
                  Open my workspace
                </a>
              </div>
            ) : (
              <AuthForm
                {...{ role, session }}
                initial={security ? "change" : "login"}
                close={() => manage(false)}
              />
            )
          ) : (
            <div className="stack">
              <h2>{role} sign in</h2>
              {provider.name ? (
                <>
                  <p>
                    Continue with the ChatGPT account signed in as{" "}
                    <strong>{provider.name}</strong>.
                  </p>
                  <button className="primary" onClick={() => enter(true)}>
                    Continue as {role.toLowerCase()}
                  </button>
                </>
              ) : (
                <a className="primary" target="_top" href={provider.signIn}>
                  Sign in with ChatGPT
                </a>
              )}
              <a
                className="link"
                target="_blank"
                rel="noopener noreferrer"
                href={resetHelp}
              >
                Forgot password?
              </a>
            </div>
          )}
          <div className="br-security">
            <LockKeyhole />
            {local
              ? "Local account · Two-step verification"
              : "Your ChatGPT account secures this workspace"}
          </div>
        </div>
      </div>
    </>
  );
}
