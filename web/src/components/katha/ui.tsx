"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, Home, Loader2, MessageCircle, Minus, Square, UserRound, Volume2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { BrandWordmark } from "@/components/brand-wordmark";
import { LogoMark } from "@/components/shell/wordmark";
import type { Step } from "@/lib/katha/api";
import { BRAND } from "@/lib/brand";
import { useReadAloud } from "@/lib/katha/speech";
import { useLang, useTranslation, useTranslator } from "@/i18n/client";

type CSSVars = React.CSSProperties & Record<`--${string}`, string | number>;
export const vars = (v: Record<string, string | number>) => v as CSSVars;

/* ---------- Brand ---------- */

export function Mark({ size = 36, bare = false, light = false }: { size?: number; bare?: boolean; light?: boolean }) {
  return (
    <span className="inline-grid shrink-0" style={{ width: size, height: size }}>
      <LogoMark tile={!bare} onDark={light} className="h-full w-full" />
    </span>
  );
}

export function Wordmark({ light = false, hindi = false }: { light?: boolean; hindi?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={30} />
      {hindi ? (
        <span className="display text-[1.35rem] leading-none" style={{ color: light ? "var(--paper)" : "var(--ink)" }}>
          {BRAND.nameHi}
        </span>
      ) : (
        <BrandWordmark height={22} style={{ color: light ? "var(--paper)" : "var(--ink)" }} />
      )}
    </span>
  );
}

/* ---------- Phone-first shell ---------- */

export function Shell({
  title,
  subtitle,
  back,
  onBack,
  right,
  children,
  footer,
  tabs,
  glow = false,
  listen,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: string;
  /** A back button that runs code instead of following a link. */
  onBack?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Show the bottom tab bar; pass a number to badge the Messages tab. */
  tabs?: boolean | { badge?: number };
  /** Paint the sunrise glow behind the top of the screen. */
  glow?: boolean;
  /** Text read aloud by the speaker button in the header, in Hindi and English. */
  listen?: { hi: string; en: string };
}) {
  const say = useSay();
  return (
    <div className="kh-desk flex min-h-dvh justify-center sm:py-6">
      <div className="relative flex w-full max-w-[460px] flex-col overflow-clip bg-[var(--paper)] sm:min-h-[calc(100dvh-3rem)] sm:rounded-[36px] sm:border sm:border-[var(--line)] sm:shadow-[var(--shadow-lg)]">
        {glow && (
          <div aria-hidden className="kh-glow-wrap kh-grain pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden">
            <div className="kh-glow kh-breathe" />
          </div>
        )}
        {(title || back || onBack || right || listen) && (
          <header className="relative z-10 flex items-center gap-3 px-5 pb-2 pt-5">
            {back && (
              <Link href={back} aria-label="Back · वापस" className="kh-icon-btn">
                <ArrowLeft size={20} />
              </Link>
            )}
            {onBack && !back && (
              <button onClick={onBack} aria-label="Back · वापस" className="kh-icon-btn">
                <ArrowLeft size={20} />
              </button>
            )}
            <div className="min-w-0 flex-1">
              {title && <h1 className="kh-rise truncate text-[1.55rem]">{typeof title === "string" ? say(title) : title}</h1>}
              {subtitle && (
                <p className="kh-rise truncate text-[0.95rem] text-[var(--muted)]" style={vars({ "--i": 1 })}>
                  {subtitle}
                </p>
              )}
            </div>
            {listen && <HeaderListen {...listen} />}
            {right}
          </header>
        )}
        <main className="relative z-10 flex-1 px-5 pb-8">{children}</main>
        {footer && (
          <div className="sticky bottom-0 z-20 border-t border-[var(--line)] bg-[var(--paper)]/95 px-5 py-4 backdrop-blur">
            {footer}
          </div>
        )}
        {tabs && <TabBar badge={typeof tabs === "object" ? tabs.badge : undefined} />}
      </div>
    </div>
  );
}

/** Its own component, so a screen's spoken line is translated only where it has one. */
function HeaderListen({ hi, en }: { hi: string; en: string }) {
  return <Listen text={useBilingual(hi, en)[0]} lang={useLang()} />;
}

const TABS = [
  { href: "/studio", icon: Home, hi: "घर", en: "Home" },
  { href: "/studio/enquiries", icon: MessageCircle, hi: "सवाल", en: "Messages" },
  { href: "/studio/profile", icon: UserRound, hi: "मैं", en: "Me" },
];

function TabLabel({ hi, en }: { hi: string; en: string }) {
  return <span>{useBilingual(hi, en)[0]}</span>;
}

function TabBar({ badge }: { badge?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Studio" className="kh-tabs sticky bottom-0 z-20">
      {TABS.map((t) => {
        const active = t.href === "/studio" ? path === "/studio" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className="kh-tab" aria-current={active ? "page" : undefined}>
            <span className="relative">
              <t.icon size={22} strokeWidth={active ? 2.3 : 1.8} />
              {!!badge && t.en === "Messages" && (
                <span className="absolute -right-2.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--clay)] px-1 text-[0.7rem] font-bold text-white">
                  {badge}
                </span>
              )}
            </span>
            <TabLabel hi={t.hi} en={t.en} />
          </Link>
        );
      })}
    </nav>
  );
}

/* ---------- Numbers that count up ---------- */

export function CountUp({ value, ms = 900, prefix = "" }: { value: number; ms?: number; prefix?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    if (reduce || value === 0) {
      raf = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf);
    }
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return (
    <span className="tabular-nums">
      {prefix}
      {shown.toLocaleString("en-IN")}
    </span>
  );
}

/* ---------- Job steps, ticked off one by one ---------- */

const STEP_LABELS: Record<string, [string, string]> = {
  upload: ["आवाज़ और फ़ोटो मिल गए", "Voice and photos received"],
  studio: ["फ़ोटो तैयार हो रही है", "Getting your photo ready to sell"],
  story: ["आपकी कहानी लिखी जा रही है", "Writing your story"],
  price: ["सही दाम निकल रहा है", "Working out a fair price"],
  passport: ["पासपोर्ट पर मुहर", "Signing the Craft Passport"],
  scouts: ["AI मिलती-जुलती चीज़ें ढूँढ रहा है", "The AI is looking for similar pieces"],
  links: ["हर दुकान का पन्ना जाँचा जा रहा है", "Checking each shop's page"],
  weigh: ["दाम का हिसाब लग रहा है", "Comparing the prices"],
  clips: ["क्लिप मिल गए", "Clips received"],
  cut: ["रील काटी जा रही है", "Cutting the reel"],
  sound: ["आवाज़ जोड़ी जा रही है", "Adding the sound"],
  finish: ["रील तैयार हो रही है", "Finishing the reel"],
};

export function StepList({ steps }: { steps: Step[] }) {
  const translate = useTranslator();
  const lang = useLang();
  return (
    <ol className="kh-card divide-y divide-[var(--line)] overflow-hidden">
      {steps.map((s, i) => {
        const [hi, en] = STEP_LABELS[s.key] ?? [s.key, s.key];
        const first = lang === "hi" ? hi : (translate(en) ?? en);
        const note =
          s.state === "done" && s.note ? DONE_NOTES[s.note] : s.state === "skipped" && s.note ? skipNote(s.note) : undefined;
        const second = [first === en ? null : en, note].filter(Boolean).join(" · ");
        const active = s.state === "running";
        return (
          <li
            key={s.key}
            className={`kh-fade flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors duration-500 ${active ? "bg-[var(--clay-soft)]" : ""}`}
            style={vars({ "--i": i })}
          >
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors duration-500 ${
                s.state === "done"
                  ? "bg-[var(--sage)] text-white"
                  : s.state === "skipped"
                    ? "bg-[var(--sand)] text-[var(--muted)]"
                    : s.state === "failed"
                      ? "bg-[var(--danger)] text-white"
                      : active
                        ? "bg-[var(--clay)] text-white"
                        : "border-2 border-[var(--line-strong)]"
              }`}
            >
              {s.state === "done" ? (
                <svg className="kh-check" width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              ) : s.state === "skipped" ? (
                <Minus size={14} />
              ) : s.state === "failed" ? (
                <X size={14} />
              ) : active ? (
                <Loader2 size={16} className="kh-spin" />
              ) : null}
            </span>
            <span className={`min-w-0 leading-tight ${s.state === "pending" ? "opacity-50" : ""}`}>
              <span className="block font-semibold">{first}</span>
              {second && <span className="block text-sm text-[var(--muted)]">{second}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** What the studio did with her photo. */
const DONE_NOTES: Record<string, string> = {
  cutout: "clean background",
  generative: "clean background",
  tidied: "better light and colour",
};

function skipNote(note: string) {
  if (note.startsWith("needs hours")) return "add hours and cost to price it";
  if (note === "original") return "using your own photo";
  return note;
}

/* ---------- The passport seal ---------- */

/** The HaatSetu seal: three threads making an arch, with the maker at the
 *  centre, ringed by the passport's name. Gold on the passport cover, sage on
 *  paper when verified, red when the signature fails. */
export function Seal({
  ok,
  size = 132,
  label,
  tone,
  animate = true,
}: {
  ok: boolean;
  size?: number;
  label?: string;
  tone?: "gold" | "ink";
  animate?: boolean;
}) {
  const hindi = useLang() === "hi";
  const arcId = `seal-arc-${useId().replace(/:/g, "")}`;
  const color = !ok ? "var(--danger)" : tone === "gold" ? "var(--gold)" : "var(--sage)";
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {animate && <span className="kh-ink absolute inset-0 rounded-full" style={{ background: color }} />}
      <svg
        className={animate ? "kh-stamp" : ""}
        style={animate ? undefined : { transform: "rotate(-8deg)" }}
        width={size}
        height={size}
        viewBox="0 0 140 140"
        role="img"
        aria-label={label}
      >
        <defs>
          <path id={arcId} d="M70 70 m-51 0 a51 51 0 1 1 102 0 a51 51 0 1 1 -102 0" />
        </defs>
        <circle cx="70" cy="70" r="65" fill="none" stroke={color} strokeWidth="3" />
        <circle cx="70" cy="70" r="40" fill="none" stroke={color} strokeWidth="1.2" />
        <text fontSize="11.5" fontWeight="600" fill={color} fontFamily="var(--font-body)" letterSpacing="1">
          <textPath href={`#${arcId}`} textLength="316" lengthAdjust="spacing">
            {ok
              ? `HAATSETU · CRAFT PASSPORT · ${hindi ? "हाथ से बना" : "MADE BY HAND"} · `
              : `NOT VERIFIED · ${hindi ? "जाँच विफल" : "DO NOT TRUST"} · NOT VERIFIED · `}
          </textPath>
        </text>
        {ok ? (
          <g fill="none" stroke={color} strokeWidth="4" strokeLinecap="round">
            <path d="M50 90V70a20 20 0 0 1 40 0v20" />
            <path d="M58 90V71a12 12 0 0 1 24 0v19" />
            <circle cx="70" cy="81" r="3.6" fill={color} stroke="none" />
          </g>
        ) : (
          <path d="M55 55l30 30M85 55l-30 30" stroke={color} strokeWidth="7" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}

/* ---------- Craft Passport cover ---------- */

/** A passport-like card in kattha leather and gold. Used in the studio (her
 *  copy) and on the public passport page (the buyer's view). */
export function PassportCover({
  id,
  title,
  maker,
  place,
  hours,
  craft,
  issued,
  ok = true,
  children,
}: {
  id: string;
  title: string;
  maker: string;
  place?: string;
  hours?: number | null;
  craft?: string;
  issued?: string;
  ok?: boolean;
  children?: React.ReactNode;
}) {
  const hindi = useLang() === "hi";
  const date = issued ? new Date(issued) : null;
  const mrz = `HS<IN<${maker.toUpperCase().replace(/[^A-Z]/g, "<").slice(0, 16)}<<${id.replace(/-/g, "").toUpperCase().slice(0, 12)}`;
  return (
    <div className="kh-passport p-6">
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] opacity-80">Craft Passport</p>
          <p className="text-[0.85rem] opacity-70">{hindi ? `शिल्प पासपोर्ट · ${BRAND.name}` : BRAND.name}</p>
        </div>
        <Seal ok={ok} tone="gold" size={78} label={ok ? "Verified" : "Not verified"} animate={false} />
      </div>
      <h3 className="relative mt-3 text-[1.7rem] text-[#fff7e8]">{title}</h3>
      <dl className="relative mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[0.95rem]">
        <Field k="कारीगर · Made by" v={maker} />
        <Field k="जगह · Made in" v={place || "—"} />
        <Field k="घंटे · Handwork" v={hours ? `${hours} hours` : "—"} />
        <Field k="हुनर · Craft" v={craft || "—"} />
        {date && !Number.isNaN(date.getTime()) && (
          <Field k="तारीख · Signed" v={date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} />
        )}
      </dl>
      {children && <div className="relative mt-5">{children}</div>}
      <p className="relative mt-5 truncate font-mono text-[0.7rem] tracking-[0.12em] opacity-55" aria-hidden>
        {mrz.padEnd(44, "<")}
      </p>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.7rem] uppercase tracking-[0.12em] opacity-65"><T k={k} /></dt>
      <dd className="truncate font-semibold text-[#fff7e8]">{v}</dd>
    </div>
  );
}

/* ---------- Toast ---------- */

const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="contents">
        {msg && (
          <div
            role="status"
            key={msg}
            className="kh-toast fixed bottom-28 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-full bg-[var(--ink)] py-3 pl-3 pr-5 text-[0.98rem] text-[var(--paper)] shadow-2xl"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--sage)]">
              <Check size={16} />
            </span>
            <T k={msg} />
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Read aloud ---------- */

/** Says so when a line could not be read aloud, instead of staying silent. */
export function useCantRead() {
  const toast = useToast();
  const say = useSay();
  const message = say("अभी सुना नहीं सकते, थोड़ी देर में कोशिश करें · Can't read this aloud right now. Try again in a minute.");
  return useCallback(() => toast(message), [toast, message]);
}

/** Reads the text aloud. `lang` is the language the text is in (an app code such as "mr"). */
export function Listen({ text, lang, label }: { text: string; lang: string; label?: boolean }) {
  const { on, toggle } = useReadAloud(useCantRead());
  return <ListenButton on={on} onClick={() => toggle(text, lang)} label={label} />;
}

/** The button alone, for a screen that does its own reading. */
export function ListenButton({ on, onClick: toggle, label, disabled }: { on: boolean; onClick: () => void; label?: boolean; disabled?: boolean }) {
  const [l1, l2] = useBilingual("सुनिए", "Listen");
  const [s1, s2] = useBilingual("रोकें", "Stop");
  const listenLabel = l2 ? `${l1} · ${l2}` : l1;
  const stopLabel = s2 ? `${s1} · ${s2}` : s1;
  const name = on ? stopLabel : listenLabel;
  return label ? (
    <button type="button" className="kh-btn kh-btn-ghost kh-btn-sm" onClick={toggle} disabled={disabled} aria-pressed={on}>
      {on ? <Square size={14} /> : <Volume2 size={16} />} {name}
    </button>
  ) : (
    <button type="button" className="kh-icon-btn" onClick={toggle} disabled={disabled} aria-label={name} aria-pressed={on} title={name}>
      {on ? <Square size={16} className="text-[var(--clay)]" /> : <Volume2 size={19} />}
    </button>
  );
}

/* ---------- Before / after ---------- */

/** Drag to compare her own photo with the studio version. */
export function Compare({ before, after, alt, children }: { before: string; after: string; alt: string; children?: React.ReactNode }) {
  const [v, setV] = useState(50);
  return (
    <div className="relative aspect-square w-full touch-pan-y select-none overflow-hidden rounded-[30px] bg-[var(--sand)] shadow-[var(--shadow-lg)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={after}
        alt={alt}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ clipPath: `inset(0 0 0 ${v}%)` }}
        draggable={false}
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white/90 shadow" style={{ left: `${v}%` }}>
        <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[var(--ink)] shadow-lg">
          ‹›
        </span>
      </span>
      <span className="kh-tag pointer-events-none absolute bottom-3 left-3 bg-black/55 text-white"><T k="पहले · Before" /></span>
      <span className="kh-tag pointer-events-none absolute bottom-3 right-3 bg-white/90 text-[var(--ink)]"><T k="बाद · After" /></span>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={(e) => setV(Number(e.target.value))}
        aria-label="Compare your photo with the studio photo"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
      {children}
    </div>
  );
}

/* ---------- Bottom sheet ---------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);
  const say = useSay();
  if (!open) return null;
  // Portal out of <main> (a z-10 stacking context) so the sheet sits above the tab bar.
  // Mount inside the .katha root so the Mitti tokens still apply.
  const host = typeof document === "undefined" ? null : (document.querySelector(".katha") ?? document.body);
  const sheet = (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={say(title)}>
      <button aria-label="Close" className="kh-scrim absolute inset-0 bg-[#2a1611]/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="kh-sheet relative max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[32px] bg-[var(--paper)] px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--line-strong)]" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-[1.5rem]">{say(title)}</h2>
          <button aria-label="Close" className="kh-icon-btn -mt-1 h-10 w-10" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
  return host ? createPortal(sheet, host) : sheet;
}

/* ---------- Small bits ---------- */

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`kh-shimmer ${className}`} />;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="kh-rise flex gap-3 rounded-[20px] bg-[var(--danger-soft)] p-4 text-[var(--danger)]">
      <AlertCircle size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="font-medium"><T k={message} /></p>
        {onRetry && (
          <button className="mt-1.5 text-sm font-semibold underline underline-offset-2" onClick={onRetry}>
            <T k="फिर कोशिश करें · Try again" />
          </button>
        )}
      </div>
    </div>
  );
}

export function Empty({ icon: Icon, hi, en }: { icon: React.ElementType; hi: string; en: string }) {
  const [first, second] = useBilingual(hi, en);
  return (
    <div className="kh-fade flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--sand)] text-[var(--muted)]">
        <Icon size={28} />
      </span>
      <p className="display mt-4 text-xl">{first}</p>
      {second && <p className="mt-1 max-w-[18rem] text-[var(--muted)]">{second}</p>}
    </div>
  );
}

/**
 * Labels written as one string, "सही दाम · Fair price".
 *
 * Hindi keeps both halves, English shows only the English, and any other
 * language shows its translation of the English. A string with no Hindi half
 * ("17 seconds · 9:16") comes back as it is.
 */
export function useSay(): (label: string) => string {
  const lang = useLang();
  const translate = useTranslator();
  return (label) => {
    const at = label.indexOf(" · ");
    if (lang === "hi" || at < 0 || !/[\u0900-\u097f]/.test(label.slice(0, at))) return label;
    const en = label.slice(at + 3);
    return translate(en) ?? en;
  };
}

export function T({ k }: { k: string }) {
  return <>{useSay()(k)}</>;
}

/** Picks the reader's own line, for text that is chosen inside a loop or an event. */
export function useOne(): (hi: string, en: string) => string {
  const lang = useLang();
  const translate = useTranslator();
  return (hi, en) => (lang === "hi" ? hi : (translate(en) ?? en));
}

/** Only the reader's own line, where there is no room for two. */
export function One({ hi, en }: { hi: string; en: string }) {
  return <>{useBilingual(hi, en)[0]}</>;
}

/**
 * The two lines every label carries: the reader's language on top, English
 * underneath. Screens are written in Hindi and English; any other language is
 * translated from the English on the fly (see i18n/client.ts).
 */
export function useBilingual(hi: string, en: string): [string, string | null] {
  const lang = useLang();
  const translated = useTranslation(en);
  if (lang === "en") return [en, null];
  if (lang === "hi") return [hi, en];
  return translated ? [translated, en] : [en, null];
}

export function Bi({ hi, en, className = "" }: { hi: string; en: string; className?: string }) {
  const [first, second] = useBilingual(hi, en);
  return (
    <span className={`leading-tight ${className}`}>
      <span className="block">{first}</span>
      {/* Inherit the colour and fade it, so it reads on a dark button as well as on paper. */}
      {second && <span data-second className="block text-[0.82em] font-normal opacity-70">{second}</span>}
    </span>
  );
}
