"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, LogOut, Phone, ShieldCheck } from "lucide-react";

import { Wordmark } from "@/components/shell/wordmark";
import { requestOfficerCode, signOutOfficer, useOfficer, verifyOfficer } from "@/lib/officer";

/** Shows the console only to a signed-in ministry officer. */
export function OfficerGate({ children }: { children: React.ReactNode }) {
  const officer = useOfficer();
  if (officer === undefined)
    return (
      <div className="grid min-h-dvh flex-1 place-items-center" aria-busy="true">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  if (!officer) return <OfficerSignIn />;
  return <>{children}</>;
}

function OfficerSignIn() {
  const [digits, setDigits] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = `+91${digits}`;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestOfficerCode(phone);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyOfficer(phone, code);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 inline-block" aria-label="HaatSetu home">
          <Wordmark showTagline />
        </Link>
        <div className="hs-card bg-cream p-6 sm:p-8">
          <span className="grid size-12 place-items-center rounded-full bg-indigo text-cream">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Programme console</h1>
          <p className="mt-1 text-muted-foreground">
            For ministry officers. Sign in with the mobile number your administrator registered.
          </p>

          {!sent ? (
            <form onSubmit={send} className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">Mobile number</span>
                <span className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                  <Phone className="size-4 text-muted-foreground" aria-hidden />
                  <span className="text-muted-foreground">+91</span>
                  <input
                    className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="98765 43210"
                    value={digits}
                    onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").slice(0, 10))}
                    autoFocus
                  />
                </span>
              </label>
              {error && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={digits.length !== 10 || busy}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:opacity-95 disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowRight className="size-5" aria-hidden />} Send code
              </button>
            </form>
          ) : (
            <form onSubmit={verify} className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">Code sent to {phone}</span>
                <input
                  className="h-12 w-full rounded-xl border border-border bg-background px-3 text-center text-xl tracking-[0.4em] outline-none focus:ring-2 focus:ring-ring"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  autoFocus
                />
              </label>
              <p className="text-xs text-muted-foreground">Pilot sign-in: the code is 123456 until SMS is switched on.</p>
              {error && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={code.length < 4 || busy}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:opacity-95 disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ShieldCheck className="size-5" aria-hidden />} Sign in
              </button>
              <button
                type="button"
                className="w-full text-sm font-medium text-muted-foreground underline underline-offset-4"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setError(null);
                }}
              >
                Use a different number
              </button>
            </form>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Are you an artisan?{" "}
          <Link href="/studio" className="font-semibold text-primary underline underline-offset-4">
            Open the studio
          </Link>
        </p>
      </div>
    </main>
  );
}

/** Who is signed in, with a sign-out button. For the sidebar and the phone menu. */
export function OfficerBadge() {
  const officer = useOfficer();
  if (!officer) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl border-2 border-cream/15 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-saffron font-bold text-ink">
        {(officer.name || "O").slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-cream">{officer.name || "Officer"}</span>
        <span className="text-xs text-cream/70">Ministry officer</span>
      </span>
      <button
        type="button"
        onClick={signOutOfficer}
        className="grid size-10 place-items-center rounded-xl text-cream/85 hover:bg-cream/10 hover:text-cream"
        aria-label="Sign out of the console"
        title="Sign out"
      >
        <LogOut className="size-4" aria-hidden />
      </button>
    </div>
  );
}
