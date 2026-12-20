"use client";

/**
 * One question, one answer: the way a person would ask.
 *
 * The question is read to her and the mic opens by itself; she answers, taps
 * once, and sees what we heard. She can fix it by typing, or close the mic and
 * not answer by voice at all. When the answer did not really answer
 * ("it is a thing I made"), the server sends one short follow-up question
 * ("Which material did you use?"); she answers that too, and the two answers
 * are joined. One follow-up per question at most, so nobody gets stuck.
 */
import { ArrowRight, Loader2, MessageCircleQuestion, Mic, Square, X } from "lucide-react";
import { useState } from "react";

import { Bi, ErrorNote, ListenButton, useBilingual, useCantRead } from "@/components/katha/ui";
import { useLang, useTranslation } from "@/i18n/client";
import { api } from "@/lib/katha/api";
import { type Recorder } from "@/lib/katha/audio";
import { asciiDigits } from "@/lib/katha/digits";
import { useAsk } from "@/lib/katha/use-ask";

/** Answers that are a story: a follow-up adds to them. Others: it replaces. */
const STORY = new Set(["what", "how", "how_long", "special", "free"]);

export function VoiceQuestion({
  field,
  hi,
  en,
  value,
  onChange,
  onNext,
  step,
  total,
  optional = false,
  numeric = false,
  nextLabel,
  onHeard,
}: {
  field: string;
  hi: string;
  en: string;
  value: string;
  onChange: (v: string) => void;
  onNext: () => void;
  step: number;
  total: number;
  optional?: boolean;
  numeric?: boolean;
  nextLabel?: React.ReactNode;
  /** The answer as shown (her script) and in English, each time we fill the box from her voice. */
  onHeard?: (shown: string, english: string) => void;
}) {
  const lang = useLang();
  const [hearing, setHearing] = useState(false);
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [askedBack, setAskedBack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q] = useBilingual(hi, en);
  const translated = useTranslation(en);
  const { saying, rec, ask, openMic, finish, drop } = useAsk({
    text: q,
    lang,
    ready: lang === "en" || lang === "hi" || translated !== null,
    answered: !!value.trim() || hearing,
    onAnswer: answer,
    onMicError: () => setError("Allow the microphone to answer by voice, or type below."),
    onCantRead: useCantRead(),
  });
  const [tapTitle] = useBilingual(rec ? "रोकने के लिए दबाइए" : "दबाकर बोलिए", rec ? "Tap to stop" : "Tap and speak");

  function mic() {
    setError(null);
    if (rec) finish();
    else openMic();
  }

  /** Reads a line, or stops reading it. */
  const listen = (line: string, reply = false) => (saying === line ? drop() : ask(line, reply));

  async function answer(r: Recorder) {
    setHearing(true);
    try {
      const replying = followUp !== null;
      const out = await api.voiceAnswer(field, await r.stop(), { language: lang, followUpAsked: askedBack });
      const heard = out.value != null && out.value !== "" ? String(out.value) : "";
      if (replying && STORY.has(field)) {
        onChange([value, out.transcript].filter(Boolean).join(" "));
      } else if (heard || (!value && (STORY.has(field) || !out.follow_up))) {
        // A short answer we did not understand stays out of the box: asking
        // again is better than saving a garbled village name.
        const shown = numeric ? asciiDigits(heard).replace(/[^\d.]/g, "") : heard || out.transcript;
        onChange(shown);
        if (heard && out.value_en != null && out.value_en !== "") onHeard?.(shown, String(out.value_en));
      }
      if (out.follow_up && !askedBack) {
        setFollowUp(out.follow_up);
        setAskedBack(true);
        ask(out.follow_up, true);
      } else {
        setFollowUp(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setHearing(false);
    }
  }

  const canGo = optional || value.trim().length > 0;

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col">
      <div className="mb-5 flex gap-1.5" aria-label={`Question ${step} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
            <span
              className="block h-full rounded-full bg-[var(--clay)] transition-all duration-500"
              style={{ width: i < step ? "100%" : "0%" }}
            />
          </span>
        ))}
      </div>

      <h1 className="kh-rise text-[1.85rem] leading-[1.15]">
        <Bi hi={hi} en={en} />
      </h1>
      <div className="mt-2">
        <ListenButton on={saying === q} onClick={() => listen(q)} disabled={hearing} label />
      </div>

      {followUp && (
        <div className="kh-pop mt-5 flex gap-3 rounded-[20px] bg-[var(--haldi-soft)] p-4">
          <MessageCircleQuestion className="mt-0.5 shrink-0 text-[var(--clay)]" size={22} />
          <div>
            <p className="text-[1.05rem] font-medium leading-snug">{followUp}</p>
            <div className="mt-2">
              <ListenButton on={saying === followUp} onClick={() => listen(followUp, true)} disabled={hearing} label />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center py-6">
        <button
          onClick={mic}
          disabled={hearing}
          aria-label={rec ? "Stop recording" : "Answer by voice"}
          className={`relative isolate grid h-24 w-24 place-items-center rounded-full bg-[var(--clay)] text-white transition-transform active:scale-95 ${
            rec ? "kh-rings" : "shadow-[0_18px_40px_-12px_rgba(194,73,26,0.8)] hover:scale-105"
          }`}
        >
          {hearing ? <Loader2 size={34} className="kh-spin" /> : rec ? <Square size={30} fill="currentColor" /> : <Mic size={38} />}
        </button>
        <p className="display mt-3 text-lg" lang={lang}>
          {hearing ? <Bi hi="सुन रहे हैं…" en="Listening…" /> : tapTitle}
        </p>
        {rec && (
          <button type="button" className="kh-btn kh-btn-quiet mt-1 text-sm" onClick={drop}>
            <X size={16} /> <Bi hi="रहने दीजिए" en="Not now" />
          </button>
        )}
      </div>

      <label className="block">
        <span className="kh-label">
          {value ? <Bi hi="हमने यह सुना (बदल सकते हैं)" en="We heard (you can change it)" /> : <Bi hi="या लिखिए" en="Or type it" />}
        </span>
        {STORY.has(field) ? (
          <textarea className="kh-input mt-1 min-h-24" value={value} onFocus={drop} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            className="kh-input mt-1"
            inputMode={numeric ? "decimal" : undefined}
            value={value}
            onFocus={drop}
            onChange={(e) => onChange(numeric ? asciiDigits(e.target.value).replace(/[^\d.]/g, "") : e.target.value)}
          />
        )}
      </label>

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}

      <button className="kh-btn kh-btn-primary kh-btn-lg mt-4 w-full" disabled={!canGo || hearing} onClick={onNext}>
        {nextLabel ?? (value || !optional ? <Bi hi="आगे" en="Next" /> : <Bi hi="छोड़ें" en="Skip" />)}{" "}
        <ArrowRight size={20} className="rtl:rotate-180" />
      </button>
    </div>
  );
}
