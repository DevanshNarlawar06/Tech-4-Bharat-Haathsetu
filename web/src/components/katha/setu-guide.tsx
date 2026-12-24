"use client";

/**
 * Setu, the helper she can call from any studio screen.
 *
 * She taps the bird, Setu asks what the problem is in her language, and she
 * says it or taps one of the likely ones. Setu answers aloud, and when the
 * answer is a place in the app it takes her there and points at the button.
 * Setu itself changes nothing: every yes is still hers to tap.
 */
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, Loader2, Mic, Package, Phone, RotateCcw, Square, ThumbsDown, ThumbsUp } from "lucide-react";

import { useLang, useTranslation } from "@/i18n/client";
import { api, type Kit } from "@/lib/katha/api";
import type { Recorder } from "@/lib/katha/audio";
import { HELP, isTopic, LIKELY, screenOf, SUPPORT, type TopicId, topicOf } from "@/lib/katha/help-topics";
import { hasUnsaved, holdPage } from "@/lib/katha/page-voice";
import { useReadAloud } from "@/lib/katha/speech";
import { useAsk } from "@/lib/katha/use-ask";

import { Setu, type SetuState } from "./setu";
import { Bi, ErrorNote, ListenButton, One, Sheet, Skeleton, useBilingual, useCantRead } from "./ui";

const ASK = {
  hi: "नमस्ते, मैं सेतु हूँ। आपको किस काम में मदद चाहिए?",
  en: "Hello, I am Setu. What do you need help with?",
};
const AGAIN = {
  hi: "माफ़ कीजिए। फिर से बताइए, क्या दिक़्क़त है?",
  en: "Sorry about that. Tell me again, what is the problem?",
};
const LOST = {
  hi: "यह समझ नहीं आया। नीचे से चुनिए, आपको क्या करना है।",
  en: "I did not understand that. Pick what you need from the list below.",
};

/** The piece on this screen, when there is one. */
const kitOf = (path: string) => path.match(/^\/studio\/kit\/([^/]+)/)?.[1] ?? null;

/** Scroll to the thing and make it pulse, once the screen has it. */
function pointAt(name: string) {
  const until = Date.now() + 10_000;
  const look = setInterval(() => {
    const el = document.querySelector<HTMLElement>(`[data-help="${name}"]`);
    // An empty wrapper is not there yet: her photo tools come with the piece.
    const there = !!el?.offsetHeight;
    if (!there && Date.now() < until) return;
    clearInterval(look);
    if (!there) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("kh-point");
    setTimeout(() => el.classList.remove("kh-point"), 7000);
  }, 200);
  return () => clearInterval(look);
}

const OpenSetu = createContext<() => void>(() => {});

/** The bird itself. Screens with a big button at the bottom put it in their header instead. */
export function SetuButton({ size = 48 }: { size?: number }) {
  const open = useContext(OpenSetu);
  const [name] = useBilingual("सेतु से मदद लीजिए", "Ask Setu for help");
  return (
    <button type="button" onClick={open} aria-label={name} aria-haspopup="dialog" className="pointer-events-auto flex shrink-0 flex-col items-center transition-transform active:scale-95">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mascot/setu-round.webp" alt="" width={size} height={size} className="rounded-full shadow-[var(--shadow-lg)]" draggable={false} />
      <span className="-mt-2.5 rounded-full bg-[var(--ink)] px-2.5 py-0.5 text-[0.78rem] font-semibold text-[var(--paper)]">
        <One hi="मदद" en="Help" />
      </span>
    </button>
  );
}

/** Wraps the studio: Setu floats over every screen but the new-piece one, which has its own SetuButton. */
export function SetuGuide({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [again, setAgain] = useState(false);
  /** The screen Setu took her to, until she says whether it helped. */
  const [took, setTook] = useState<string | null>(null);
  const stopLooking = useRef<() => void>(undefined);

  const show = (sorry: boolean) => {
    holdPage(true);
    setTook(null);
    setAgain(sorry);
    setOpen(true);
  };
  const close = useCallback(() => {
    holdPage(false);
    setOpen(false);
  }, []);
  useEffect(
    () => () => {
      holdPage(false);
      stopLooking.current?.();
    },
    [],
  );

  function go(topic: TopicId, kitId: string) {
    const { to, point } = topicOf(topic);
    if (!to) return;
    const url = to(kitId);
    close();
    setTook(url.split("?")[0]);
    router.push(url);
    stopLooking.current?.();
    if (point) stopLooking.current = pointAt(point);
  }

  const screen = screenOf(path);
  const floats = screen !== "new";
  const tabs = screen === "home" || screen === "messages" || screen === "profile";
  return (
    <OpenSetu.Provider value={() => show(false)}>
      {/* Room at the end of the page, so the last button can be scrolled clear of Setu. */}
      <div className={floats ? "contents [&_main]:pb-28" : "contents"}>{children}</div>
      <div
        className={`pointer-events-none fixed inset-x-0 z-30 mx-auto flex w-full max-w-[460px] items-end justify-end gap-2 px-4 ${
          tabs ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"
        }`}
      >
        {took === path && !open && (
          <div role="status" className="kh-pop pointer-events-auto mb-3 rounded-[22px] bg-[var(--ink)] p-3 pl-4 text-[var(--paper)] shadow-2xl">
            <p className="mb-2 text-[0.98rem]"><Bi hi="क्या इससे काम बना?" en="Did this help?" /></p>
            <div className="flex gap-2">
              <button className="kh-btn kh-btn-sm bg-[var(--sage)] text-white" onClick={() => setTook(null)}>
                <ThumbsUp size={16} /> <One hi="हाँ" en="Yes" />
              </button>
              <button className="kh-btn kh-btn-sm border border-white/30" onClick={() => show(true)}>
                <ThumbsDown size={16} /> <One hi="नहीं" en="No" />
              </button>
            </div>
          </div>
        )}
        {floats && <SetuButton size={64} />}
      </div>
      <Sheet open={open} onClose={close} title="मदद · Help">
        <Panel path={path} again={again} onGo={go} />
      </Sheet>
    </OpenSetu.Provider>
  );
}

type Found = { topic: TopicId; kitId: string | null; heard?: string };

function Panel({ path, again, onGo }: { path: string; again: boolean; onGo: (topic: TopicId, kitId: string) => void }) {
  const [found, setFound] = useState<Found | null>(null);
  const [tries, setTries] = useState(0);
  if (found)
    return (
      <Answer
        found={found}
        here={kitOf(path)}
        onGo={onGo}
        onBack={() => {
          setFound(null);
          setTries(tries + 1);
        }}
      />
    );
  return <Question key={tries} path={path} again={again || tries > 0} onFound={setFound} />;
}

/* ---------- What is the problem? ---------- */

function Question({ path, again, onFound }: { path: string; again: boolean; onFound: (f: Found) => void }) {
  const lang = useLang();
  const screen = screenOf(path);
  const line = again ? AGAIN : ASK;
  const [text, second] = useBilingual(line.hi, line.en);
  const translated = useTranslation(line.en);
  const [lost] = useBilingual(LOST.hi, LOST.en);
  const [thinking, setThinking] = useState(false);
  const [heard, setHeard] = useState("");
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [missed, setMissed] = useState(false);
  const [all, setAll] = useState(again);
  const [error, setError] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const { saying, rec, ask, openMic, finish, drop } = useAsk({
    text,
    lang,
    ready: lang === "en" || lang === "hi" || translated !== null,
    answered: thinking,
    helper: true,
    onAnswer: answer,
    onMicError: () => setError("Allow the microphone, or pick from the list below."),
    onCantRead: useCantRead(),
  });

  /** Not understood: say so and show every topic. The mic stays closed. */
  function giveUp() {
    setFollowUp(null);
    setMissed(true);
    setAll(true);
  }

  async function answer(r: Recorder) {
    setThinking(true);
    setError(null);
    setMissed(false);
    try {
      const out = await api.assist(await r.stop(), { screen, language: lang, before: followUp ? heard : "" });
      if (!here.current) return;
      setHeard(out.transcript);
      // A person is only offered when there is a number to call.
      if (isTopic(out.topic) && (out.topic !== "person" || SUPPORT)) onFound({ topic: out.topic, kitId: out.kit_id, heard: out.transcript });
      else if (out.follow_up) {
        setFollowUp(out.follow_up);
        ask(out.follow_up, true);
      } else giveUp();
    } catch (e) {
      if (!here.current) return;
      setError((e as Error).message);
      setAll(true);
    } finally {
      if (here.current) setThinking(false);
    }
  }

  const topics = (all ? (Object.keys(HELP) as TopicId[]) : LIKELY[screen]).filter((id) => id !== "person" || SUPPORT);
  const state: SetuState = error ? "sorry" : thinking ? "thinking" : rec ? "listening" : saying ? "talking" : missed ? "sorry" : "idle";

  return (
    <div className="text-center">
      <Setu state={state} size={150} className="mx-auto h-[150px] w-[150px]" />
      <div aria-live="polite" className="mt-2">
        <p className="display text-[1.3rem] leading-snug">{missed ? lost : (followUp ?? text)}</p>
        {second && !followUp && !missed && <p className="mt-1 text-sm text-[var(--muted)]">{second}</p>}
        {heard && (followUp || missed) && <p className="mt-2 text-[0.95rem] text-[var(--muted)]">“{heard}”</p>}
      </div>

      <button
        type="button"
        onClick={rec ? finish : openMic}
        disabled={thinking}
        aria-label={rec ? "Stop recording" : "Say the problem"}
        className={`relative isolate mx-auto mt-5 grid h-20 w-20 place-items-center rounded-full bg-[var(--clay)] text-white transition-transform active:scale-95 ${
          rec ? "kh-rings" : "shadow-[0_18px_40px_-12px_rgba(194,73,26,0.8)]"
        }`}
      >
        {thinking ? <Loader2 size={30} className="kh-spin" /> : rec ? <Square size={26} fill="currentColor" /> : <Mic size={32} />}
      </button>
      <p className="mt-2.5 font-semibold">
        {thinking ? <Bi hi="सोच रहे हैं…" en="Thinking…" /> : rec ? <Bi hi="बोलिए, फिर दबाइए" en="Speak, then tap" /> : <Bi hi="दबाइए और बोलिए" en="Tap and speak" />}
      </p>
      {error && <div className="mt-4 text-left"><ErrorNote message={error} /></div>}

      <p className="mb-2 mt-6 text-sm text-[var(--muted)]"><One hi="या इनमें से चुनिए" en="Or pick one" /></p>
      <div className="grid grid-cols-2 gap-2">
        {topics.map((id) => {
          const { icon: Icon, label } = topicOf(id);
          return (
            <button
              key={id}
              type="button"
              disabled={thinking}
              onClick={() => {
                drop();
                onFound({ topic: id, kitId: null });
              }}
              className="flex min-h-[76px] items-center gap-2.5 rounded-[20px] bg-[var(--sand)] p-3 text-left text-[0.98rem] font-semibold leading-tight active:scale-[0.98]"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--surface)] text-[var(--clay)]">
                <Icon size={20} />
              </span>
              <One {...label} />
            </button>
          );
        })}
      </div>
      {!all && (
        <button type="button" className="kh-btn kh-btn-quiet mt-2 w-full text-sm" onClick={() => setAll(true)}>
          <One hi="और दिखाइए" en="Show more" />
        </button>
      )}
    </div>
  );
}

/* ---------- The answer ---------- */

function Answer({ found, here, onGo, onBack }: { found: Found; here: string | null; onGo: (topic: TopicId, kitId: string) => void; onBack: () => void }) {
  const lang = useLang();
  const topic = topicOf(found.topic);
  const [text, second] = useBilingual(topic.say.hi, topic.say.en);
  const translated = useTranslation(topic.say.en);
  const { on, read, toggle } = useReadAloud(useCantRead());
  const kitId = found.kitId ?? here;
  const choose = !!topic.piece && !kitId;

  // Read it once, waiting a moment for her language to arrive.
  const spoken = useRef(false);
  const ready = lang === "en" || lang === "hi" || translated !== null;
  useEffect(() => {
    const t = setTimeout(
      () => {
        if (spoken.current) return;
        spoken.current = true;
        read(text, lang);
      },
      ready ? 0 : 2500,
    );
    return () => clearTimeout(t);
  }, [ready, read, text, lang]);

  return (
    <div>
      {found.heard && <p className="mb-3 text-center text-[0.95rem] text-[var(--muted)]">“{found.heard}”</p>}
      <Setu state={on ? "talking" : topic.to ? "point" : "idle"} size={150} className="mx-auto h-[150px] w-[150px]" />
      <div className="mt-2 text-center" aria-live="polite">
        <p className="text-[1.2rem] font-medium leading-snug">{text}</p>
        {second && <p className="mt-1.5 text-sm text-[var(--muted)]">{second}</p>}
        <div className="mt-3 flex justify-center">
          <ListenButton on={on} onClick={() => toggle(text, lang)} label />
        </div>
      </div>

      {topic.to && hasUnsaved() && (
        <p className="mt-5 rounded-[18px] bg-[var(--haldi-soft)] p-3.5 text-[0.95rem] text-[#7a4b05]">
          <Bi hi="यह नई चीज़ अभी रखी नहीं गई है। अभी जाएँगे तो फिर से बतानी होगी।" en="This new piece is not saved yet. If you go now, you will have to tell us about it again." />
        </p>
      )}
      {topic.to && !choose && (
        <button type="button" className="kh-btn kh-btn-primary kh-btn-lg mt-5 w-full" onClick={() => onGo(found.topic, kitId ?? "")}>
          <Bi hi="वहाँ ले चलिए" en="Take me there" /> <ArrowRight size={20} className="rtl:rotate-180" />
        </button>
      )}
      {choose && <WhichPiece onPick={(id) => onGo(found.topic, id)} onAdd={() => onGo("add_piece", "")} />}
      {found.topic === "person" && SUPPORT && (
        <a href={`https://wa.me/${SUPPORT}`} target="_blank" rel="noreferrer" className="kh-btn kh-btn-primary kh-btn-lg mt-5 w-full">
          <Phone size={20} /> WhatsApp
        </a>
      )}
      <button type="button" className="kh-btn kh-btn-quiet mt-2 w-full" onClick={onBack}>
        <RotateCcw size={16} /> <Bi hi="कुछ और पूछना है" en="Ask something else" />
      </button>
    </div>
  );
}

function WhichPiece({ onPick, onAdd }: { onPick: (id: string) => void; onAdd: () => void }) {
  const hindi = useLang() === "hi";
  const [kits, setKits] = useState<Kit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api.kits().then(
      (all) => {
        setKits(all.filter((k) => k.status === "ready"));
        setError(null);
      },
      (e) => setError(e.message),
    );
  }, []);
  useEffect(load, [load]);

  if (error) return <div className="mt-5"><ErrorNote message={error} onRetry={load} /></div>;
  if (!kits) return <Skeleton className="mt-5 h-20" />;
  if (!kits.length)
    return (
      <button type="button" className="kh-btn kh-btn-primary kh-btn-lg mt-5 w-full" onClick={onAdd}>
        <Mic size={20} /> <Bi hi="पहले एक चीज़ जोड़िए" en="Add a piece first" />
      </button>
    );
  return (
    <div className="mt-5">
      <p className="mb-2 font-semibold"><Bi hi="कौन सी चीज़?" en="Which piece?" /></p>
      <div className="max-h-[38dvh] space-y-2 overflow-y-auto">
        {kits.map((k) => {
          const img = k.post_image_url || k.image_urls[0];
          return (
            <button key={k.id} type="button" onClick={() => onPick(k.id)} className="flex w-full items-center gap-3 rounded-[20px] bg-[var(--sand)] p-2 pr-3 text-left">
              <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-[var(--surface)] text-[var(--muted)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img ? <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Package size={20} />}
              </span>
              <span className="line-clamp-2 min-w-0 flex-1 font-semibold">
                {(hindi ? k.product?.title_hi || k.product?.title_en : k.product?.title_en || k.product?.title_hi) || <One hi="आपकी चीज़" en="Your piece" />}
              </span>
              <ChevronRight size={18} className="shrink-0 text-[var(--muted)] rtl:rotate-180" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
