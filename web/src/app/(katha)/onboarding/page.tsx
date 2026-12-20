"use client";

/* Language, the short story, sign-in and "about you". Once all of it is done
   this hands over to the studio, or to the studio page she was heading for. */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, Phone } from "lucide-react";

import { LanguagePicker } from "@/components/katha/language-picker";
import { AboutYou, ChooseLanguage, Story } from "@/components/katha/onboarding";
import { Bi, ErrorNote, One, Shell, ToastHost, Wordmark, vars } from "@/components/katha/ui";
import { useStage } from "@/components/katha/use-stage";
import { api, ApiError, saveSession } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";

export default function Onboarding() {
  const router = useRouter();
  const { stage, refresh } = useStage();

  useEffect(() => {
    if (stage !== "app") return;
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    // Only ever a page of the studio, whatever the link says.
    router.replace(/^\/studio([/?]|$)/.test(next) ? next : "/studio");
  }, [stage, router]);

  if (stage === null || stage === "app") return <div className="kh-desk min-h-dvh" />;
  return (
    <ToastHost>
      {stage === "language" && <ChooseLanguage onDone={refresh} />}
      {stage === "story" && <Story onDone={refresh} />}
      {stage === "signin" && <SignIn onDone={refresh} />}
      {stage === "about" && <AboutYou onDone={refresh} />}
    </ToastHost>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const raw = phone.replace(/\D/g, "");
  const digits = raw.length === 12 && raw.startsWith("91") ? raw.slice(2) : raw;
  const e164 = `+91${digits}`;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api.requestOtp(e164);
      setSent(true);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const t = await api.verifyOtp(e164, code);
      saveSession({ token: t.access_token, userId: t.user_id, name: t.name, role: t.role, onboarded: t.onboarded ?? true, phone: e164 });
      onDone();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      glow
      listen={{
        hi: "हाटसेतु में आपका स्वागत है। अपना दस अंकों का फ़ोन नंबर लिखिए और आगे दबाइए। फिर फ़ोन पर आया कोड लिखिए।",
        en: "Welcome to HaatSetu. Type your ten digit phone number and tap Send code. Then type the code that comes to your phone.",
      }}
      right={<LanguagePicker />}
    >
      <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col justify-between pt-1 sm:min-h-[calc(100dvh-11rem)]">
        <div>
          <div className="kh-rise">
            <Wordmark />
          </div>
          <h1 className="kh-rise mt-16 text-[2.7rem] leading-[1.08]" style={vars({ "--i": 1 })}>
            <Bi hi="आपका हुनर, आपकी कहानी।" en="Your craft, your story." className="[&>[data-second]]:mt-2 [&>[data-second]]:text-[1.1rem]" />
          </h1>
          <p className="kh-rise mt-4 max-w-[22rem] text-[1.08rem] text-[var(--muted)]" style={vars({ "--i": 2 })}>
            <Bi hi="अपने फ़ोन नंबर से अंदर आइए।" en="Sign in with your phone number." />
          </p>
        </div>

        <div className="kh-rise mt-10 space-y-3" style={vars({ "--i": 3 })}>
          {!sent ? (
            <>
              <label className="kh-label" htmlFor="phone">
                <Bi hi="मोबाइल नंबर" en="Mobile number" />
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 flex -translate-y-1/2 items-center gap-2 text-[var(--muted)]">
                  <Phone size={18} /> +91
                </span>
                <input
                  id="phone"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  className="kh-input pl-[5.5rem] text-xl tracking-wider"
                  placeholder="98765 43210"
                  maxLength={16}
                  value={phone}
                  onChange={(e) => setPhone(asciiDigits(e.target.value).replace(/[^\d ]/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && digits.length === 10 && send()}
                />
              </div>
              <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={digits.length !== 10 || busy} onClick={send}>
                {busy ? <Loader2 size={20} className="kh-spin" /> : null} <Bi hi="कोड भेजें" en="Send code" /> <ArrowRight size={20} />
              </button>
            </>
          ) : (
            <>
              <label className="kh-label" htmlFor="code">
                <One hi="कोड डालें" en="Enter the code" />{" "}
                <span className="font-normal text-[var(--muted)]">· Code sent to +91 {digits}</span>
              </label>
              <input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                className="kh-input text-center text-2xl tracking-[0.5em]"
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(asciiDigits(e.target.value).replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && code.length === 6 && verify()}
              />
              <p className="text-sm text-[var(--muted)]">Pilot sign-in: the code is 123456 until SMS is switched on.</p>
              <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={code.length !== 6 || busy} onClick={verify}>
                {busy ? <Loader2 size={20} className="kh-spin" /> : null} <Bi hi="आगे बढ़ें" en="Continue" /> <ArrowRight size={20} />
              </button>
              <button
                className="kh-btn kh-btn-quiet w-full"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setError(null);
                }}
              >
                <Bi hi="नंबर बदलें" en="Change number" />
              </button>
            </>
          )}
          {error && <ErrorNote message={error} />}
        </div>
      </div>
    </Shell>
  );
}
