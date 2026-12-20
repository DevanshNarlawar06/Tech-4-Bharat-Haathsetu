"use client";

/**
 * The first minutes with HaatSetu, before and just after sign-in:
 *
 *   1. Pick a language (any of the 22, or English). Everything after speaks it.
 *   2. The story, in four screens: speak, fair price, the Craft Passport, your yes.
 *   3. Sign in with the phone (the studio layout's SignIn).
 *   4. About you: name, village, district, craft, years. One question per
 *      screen, by voice or by typing, with a follow-up when we did not get it.
 *   5. Your photo (optional): painted into an avatar, her profile picture.
 *   6. Your wage: the number the fair-price floor is built on.
 *
 * Steps 1 and 2 are remembered on the phone; 4 to 6 on her account
 * (POST /onboarding/done), so a new phone does not ask her again.
 */
import { ArrowRight, BadgeCheck, Check, Hand, IndianRupee, Loader2, Mic } from "lucide-react";
import { useEffect, useState } from "react";

import { LanguageGrid, LanguagePicker } from "@/components/katha/language-picker";
import { PhotoStep } from "@/components/katha/photo-step";
import { Bi, ErrorNote, One, Shell, Wordmark, useBilingual, vars } from "@/components/katha/ui";
import { setLang, useLang } from "@/i18n/client";
import { api, clearSession, getSession, saveSession, type Profile } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";
import { VoiceQuestion } from "@/components/katha/voice-question";

export const INTRO_KEY = "hs.intro";

/* ---------- 1. Language ---------- */

export function ChooseLanguage({ onDone }: { onDone: () => void }) {
  return (
    <Shell glow>
      <div className="pt-4">
        <div className="kh-rise">
          <Wordmark />
        </div>
        <h1 className="kh-rise mt-10 text-[2.1rem] leading-[1.1]" style={vars({ "--i": 1 })}>
          अपनी भाषा चुनिए
          <span className="mt-1 block text-[1.2rem] font-normal text-[var(--muted)]">Choose your language</span>
        </h1>
        <div className="kh-rise mt-8" style={vars({ "--i": 2 })}>
          <LanguageGrid
            onPick={(code) => {
              setLang(code);
              onDone();
            }}
          />
        </div>
      </div>
    </Shell>
  );
}

/* ---------- 2. The story ---------- */

const SLIDES = [
  {
    icon: Mic,
    photo: "/media/crafts/c077.webp",
    hi: ["बोलिए, बस।", "अपनी चीज़ के बारे में अपनी भाषा में बोलिए। लिखना नहीं पड़ेगा। हम आपकी बात से कहानी, फ़ोटो और लिस्टिंग बना देंगे।"],
    en: ["Just speak.", "Talk about your piece in your own language. No typing. We turn your words into its story, a clean photo and a listing."],
  },
  {
    icon: IndianRupee,
    photo: "/media/crafts/c021.webp",
    hi: ["सही दाम, पक्का।", "आपके घंटे और सामान की लागत से एक न्यूनतम दाम बनता है। उससे नीचे कोई भी दाम नहीं रख सकता, हम भी नहीं।"],
    en: ["A fair price, always.", "Your hours and your material cost set a lowest price. Nobody can sell below it, not even us."],
  },
  {
    icon: BadgeCheck,
    photo: "/media/crafts/c009.webp",
    hi: ["आपके नाम की मुहर।", "हर चीज़ को एक शिल्प पासपोर्ट मिलता है। ख़रीदार QR से देखता है कि इसे आपने बनाया, कहाँ और कितनी मेहनत से।"],
    en: ["Your name on every piece.", "Each piece gets a Craft Passport. A buyer scans it and sees that you made it, where, and how many hours it took."],
  },
  {
    icon: Hand,
    photo: "/media/crafts/c101.webp",
    hi: ["आपकी हाँ के बिना कुछ नहीं।", "कोई पोस्ट, दाम या संदेश आपकी हाँ के बिना बाहर नहीं जाता। फ़ैसला हमेशा आपका।"],
    en: ["Nothing goes out without your yes.", "No post, price or message leaves without your approval. It is always your call."],
  },
] as const;

export function Story({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const lang = useLang();
  const slide = SLIDES[i];
  const Icon = slide.icon;
  const [title] = useBilingual(slide.hi[0], slide.en[0]);
  const [body, bodyEn] = useBilingual(slide.hi[1], slide.en[1]);
  const [next] = useBilingual(i === SLIDES.length - 1 ? "शुरू करें" : "आगे", i === SLIDES.length - 1 ? "Get started" : "Next");
  const [skip] = useBilingual("छोड़ें", "Skip");
  const finish = () => {
    localStorage.setItem(INTRO_KEY, "1");
    onDone();
  };

  return (
    <Shell
      right={
        <div className="flex items-center gap-2">
          <LanguagePicker />
          <button type="button" className="kh-btn kh-btn-quiet kh-btn-sm" onClick={finish}>
            {skip}
          </button>
        </div>
      }
      onBack={i > 0 ? () => setI(i - 1) : undefined}
    >
      <div key={i} className="flex min-h-[calc(100dvh-9rem)] flex-col justify-between sm:min-h-[calc(100dvh-12rem)]">
        <div>
          <div className="kh-rise relative mt-2 aspect-[4/3] overflow-hidden rounded-[28px] bg-[var(--sand)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={slide.photo} alt="" className="h-full w-full object-cover" />
            <span className="absolute bottom-4 left-4 grid h-14 w-14 place-items-center rounded-full bg-[var(--paper)] text-[var(--clay)] shadow-lg">
              <Icon size={26} />
            </span>
          </div>
          <h1 className="kh-rise mt-7 text-[2rem] leading-[1.12]" style={vars({ "--i": 1 })} lang={lang}>
            {title}
          </h1>
          <p className="kh-rise mt-3 text-[1.08rem] leading-relaxed" style={vars({ "--i": 2 })} lang={lang}>
            {body}
          </p>
          {bodyEn && lang !== "en" && (
            <p className="kh-rise mt-2 text-[0.92rem] text-[var(--muted)]" style={vars({ "--i": 3 })}>
              {bodyEn}
            </p>
          )}
        </div>

        <div className="mt-8">
          <div className="mb-5 flex justify-center gap-2" aria-hidden>
            {SLIDES.map((_, j) => (
              <span key={j} className={`h-2 rounded-full transition-all ${j === i ? "w-7 bg-[var(--clay)]" : "w-2 bg-[var(--line-strong)]"}`} />
            ))}
          </div>
          <button
            type="button"
            className="kh-btn kh-btn-primary kh-btn-lg w-full"
            onClick={() => (i === SLIDES.length - 1 ? finish() : setI(i + 1))}
          >
            {next} <ArrowRight size={20} className="rtl:rotate-180" />
          </button>
        </div>
      </div>
    </Shell>
  );
}

/* ---------- 4 to 6. About you, your photo, your wage ---------- */

type Form = { name: string; village: string; district: string; craft: string; years_experience: string; wage_per_hour: string };

const ABOUT: { field: keyof Form; hi: string; en: string; optional?: boolean; numeric?: boolean }[] = [
  { field: "name", hi: "आपका नाम क्या है?", en: "What is your name?" },
  { field: "village", hi: "आप किस गाँव या शहर से हैं?", en: "Which village or town are you from?" },
  { field: "district", hi: "वह किस ज़िले में है?", en: "Which district is that in?", optional: true },
  { field: "craft", hi: "आप क्या बनाती हैं?", en: "What do you make?" },
  { field: "years_experience", hi: "आप कितने साल से यह काम कर रही हैं?", en: "How many years have you done this work?", optional: true, numeric: true },
];

export function AboutYou({ onDone }: { onDone: () => void }) {
  const lang = useLang();
  const [step, setStep] = useState<"about" | "photo" | "wage">("about");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [qi, setQi] = useState(0);
  const [form, setForm] = useState<Form>({ name: "", village: "", district: "", craft: "", years_experience: "", wage_per_hour: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The English form of each answer we heard, kept while the box still shows
  // what we heard. If she edits the box, the server works out the English.
  const [english, setEnglish] = useState<Partial<Record<keyof Form, { shown: string; en: string }>>>({});
  const enOf = (field: keyof Form) => {
    const e = english[field];
    return e && e.shown === form[field] ? e.en : form[field];
  };

  useEffect(() => {
    api
      .profile()
      .then((p: Profile) => {
        setAvatar(p.avatar_url ?? null);
        setForm((f) => ({
          ...f,
          name: p.name === "New artisan" ? "" : p.name_local || p.name,
          village: p.village ?? "",
          district: p.district ?? "",
          craft: p.craft ?? "",
          years_experience: p.years_experience ? String(p.years_experience) : "",
          wage_per_hour: p.wage_per_hour ? String(p.wage_per_hour) : "",
        }));
      })
      .catch(() => {});
  }, []);

  const [wageWhy, wageWhyEn] = useBilingual(
    "एक घंटे के काम के लिए आप कम से कम कितना चाहती हैं? इसी से हर चीज़ का न्यूनतम दाम बनेगा। ख़ाली छोड़ें तो हम सरकारी न्यूनतम मज़दूरी लेंगे।",
    "What should one hour of your work earn, at the least? Every piece's lowest price is built from this. Leave it empty and we use the government minimum wage.",
  );

  async function saveAbout() {
    setBusy(true);
    setError(null);
    try {
      const shownName = form.name.trim();
      const nameEn = enOf("name").trim();
      await api.updateProfile({
        name: nameEn,
        name_local: nameEn !== shownName ? shownName : undefined,
        spoken_language: lang,
        village: enOf("village") || undefined,
        district: enOf("district") || undefined,
        craft: enOf("craft") || undefined,
        years_experience: form.years_experience ? Number(form.years_experience) : undefined,
        preferred_language: lang,
      } as Partial<Profile>);
      setStep("photo");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      if (form.wage_per_hour) await api.updateProfile({ wage_per_hour: Number(form.wage_per_hour) } as Partial<Profile>);
      const p = await api.finishOnboarding();
      const s = getSession();
      if (s) saveSession({ ...s, name: p.name_local || p.name, onboarded: true });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "photo") {
    return (
      <PhotoStep
        initial={avatar}
        onBack={() => { setQi(ABOUT.length - 1); setStep("about"); }}
        onNext={(a) => { setAvatar(a); setStep("wage"); }}
      />
    );
  }

  if (step === "wage") {
    return (
      <Shell onBack={() => setStep("photo")} right={<LanguagePicker />}>
        <div className="flex min-h-[calc(100dvh-9rem)] flex-col justify-between">
          <div>
            <span className="kh-rise grid h-16 w-16 place-items-center rounded-full bg-[var(--haldi-soft)] text-[var(--clay)]">
              <IndianRupee size={28} />
            </span>
            <h1 className="kh-rise mt-6 text-[1.9rem] leading-[1.12]" style={vars({ "--i": 1 })}>
              <Bi hi="आपकी मेहनत का दाम" en="What your hour is worth" />
            </h1>
            <p className="kh-rise mt-3 text-[1.05rem] leading-relaxed" style={vars({ "--i": 2 })} lang={lang}>
              {wageWhy}
            </p>
            {wageWhyEn && <p className="mt-2 text-sm text-[var(--muted)]">{wageWhyEn}</p>}
            <div className="kh-rise relative mt-7" style={vars({ "--i": 3 })}>
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-[var(--muted)]">₹</span>
              <input
                className="kh-input pl-10 text-2xl"
                inputMode="numeric"
                placeholder="80"
                value={form.wage_per_hour}
                onChange={(e) => setForm({ ...form, wage_per_hour: asciiDigits(e.target.value).replace(/\D/g, "").slice(0, 5) })}
                aria-label="Rupees per hour"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--muted)]">/ hr</span>
            </div>
          </div>
          <div className="mt-8 space-y-3">
            {error && <ErrorNote message={error} />}
            <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={busy} onClick={finish}>
              {busy ? <Loader2 className="kh-spin" /> : <Check />} <Bi hi="हो गया, चलिए शुरू करें" en="Done, let's begin" />
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  const q = ABOUT[qi];
  const last = qi === ABOUT.length - 1;
  return (
    <Shell right={<LanguagePicker />} onBack={qi > 0 ? () => setQi(qi - 1) : undefined}>
      {/* Coming back to an unfinished sign-up lands here, past the phone step: show
          whose it is, with a way to use another number. Clearing the session
          takes her to the phone screen. */}
      {qi === 0 && (
        <p className="mb-5 flex flex-wrap items-center justify-between gap-x-3 text-sm text-[var(--muted)]">
          <span dir="ltr">{getSession()?.phone?.replace(/^(\+91)(\d{5})(\d{5})$/, "$1 $2 $3")}</span>
          <button type="button" className="kh-btn kh-btn-quiet kh-btn-sm" onClick={clearSession}>
            <One hi="दूसरा नंबर इस्तेमाल करें" en="Use a different number" />
          </button>
        </p>
      )}
      <VoiceQuestion
        key={q.field}
        field={q.field}
        hi={q.hi}
        en={q.en}
        value={form[q.field]}
        onChange={(v) => setForm((f) => ({ ...f, [q.field]: v }))}
        onHeard={(shown, en) => setEnglish((m) => ({ ...m, [q.field]: { shown, en } }))}
        onNext={() => (last ? saveAbout() : setQi(qi + 1))}
        step={qi + 1}
        total={ABOUT.length}
        optional={q.optional}
        numeric={q.numeric}
        nextLabel={busy ? <Loader2 className="kh-spin" /> : undefined}
      />
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
    </Shell>
  );
}
