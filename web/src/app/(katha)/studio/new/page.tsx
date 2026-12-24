"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Camera, Check, Mic, Pause, Play, Plus, RotateCcw, ShieldCheck, Square, Upload, X } from "lucide-react";

import { Bi, ErrorNote, ListenButton, One, Shell, StepList, T, useBilingual, useCantRead, vars } from "@/components/katha/ui";
import { Price } from "@/components/katha/price";
import { usePriceAdvice } from "@/components/katha/price-advice";
import { SetuButton } from "@/components/katha/setu-guide";
import { VoiceQuestion } from "@/components/katha/voice-question";
import { api, newClientId, type Job, type Kit } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";
import { shrinkPhoto } from "@/lib/katha/photo";
import { useLang, useTranslation } from "@/i18n/client";
import { type Recorder, toWav } from "@/lib/katha/audio";
import { setUnsaved } from "@/lib/katha/page-voice";
import { useAsk } from "@/lib/katha/use-ask";

type Stage = "speak" | "photos" | "details" | "making" | "price";

const PROMPTS = [
  { hi: "यह क्या है?", en: "What is it?" },
  { hi: "कैसे बनाया?", en: "How did you make it?" },
  { hi: "कितना समय लगा?", en: "How long did it take?" },
  { hi: "क्या ख़ास है?", en: "What makes it special?" },
];

// Asked one at a time. The first is needed; the rest can be skipped.
const QUESTIONS = [
  { field: "what", hi: "यह क्या है? किस चीज़ से बना है?", en: "What is this piece? What is it made of?" },
  { field: "how", hi: "आपने इसे कैसे बनाया?", en: "How did you make it?" },
  { field: "how_long", hi: "इसे बनाने में कितना समय लगा?", en: "How long did it take to make?" },
  { field: "special", hi: "इसमें क्या ख़ास है?", en: "What makes it special?" },
] as const;
type Answers = Partial<Record<(typeof QUESTIONS)[number]["field"], string>>;

// The title shows one line only: Hindi for Hindi readers, else English.
const HEAD: Record<Stage, [string, string]> = {
  speak: ["बोलिए · Speak", "Tell us about the piece"],
  photos: ["फ़ोटो · Photos", "One to three photos"],
  details: ["समय और लागत · Time and cost", "So we can protect your wage"],
  making: ["बन रहा है… · Making it…", "This takes about a minute"],
  price: ["दाम तय कीजिए · Set your price", "The AI suggests, you decide"],
};

const SAY: Record<Stage, { hi: string; en: string }> = {
  speak: {
    hi: "अपनी चीज़ के बारे में बताइए। यह क्या है, कैसे बनाया, कितना समय लगा, और इसमें क्या ख़ास है। बोल लेने के बाद माइक दबाइए।",
    en: "Tell us about your piece. What it is, how you made it, how long it took, and what makes it special. When you have finished, tap the microphone.",
  },
  photos: {
    hi: "अपनी चीज़ की एक से तीन फ़ोटो लीजिए। दिन की रोशनी में, सादे पीछे के साथ। पहली फ़ोटो सबसे ज़रूरी है।",
    en: "Take one to three photos of your piece, in daylight, with a plain background. The first photo matters most.",
  },
  details: {
    hi: "इसे बनाने में कितने घंटे लगे, और सामान पर कितने रुपये लगे, बताइए। इससे आपकी मज़दूरी पक्की होती है। कोई इससे कम दाम नहीं लगा सकता।",
    en: "Tell us how many hours it took and what the materials cost. This protects your wage. Nobody can set a price below it.",
  },
  making: {
    hi: "हम आपकी कहानी, फ़ोटो, सही दाम और पासपोर्ट बना रहे हैं। एक मिनट लगेगा।",
    en: "We are writing your story, cleaning the photo, working out a fair price and signing the passport. It takes about a minute.",
  },
  price: {
    hi: "अब दाम तय कीजिए। AI देख रहा है कि ऐसी चीज़ें बाज़ार में कितने की बिकती हैं। चाहें तो उसका सुझाव लीजिए, चाहें तो अपना दाम रखिए।",
    en: "Now set your price. The AI looks at what pieces like yours sell for. Take its suggestion, or keep your own price.",
  },
};

export default function NewPiece() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("speak");
  const [audio, setAudio] = useState<Blob | null>(null);
  // One question at a time by default; "one long voice note" is still there.
  const [answers, setAnswers] = useState<Answers>({});
  const [qi, setQi] = useState(0);
  const [longNote, setLongNote] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [hours, setHours] = useState<string>("");
  const [material, setMaterial] = useState<string>("");
  const [job, setJob] = useState<Job | null>(null);
  const [kitId, setKitId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Kit | null>(null);
  const [wage, setWage] = useState<number | undefined>();
  const clientId = useRef(newClientId());

  const stepIndex = { speak: 0, photos: 1, details: 2, making: 3, price: 3 }[stage];

  const said = Object.fromEntries(Object.entries(answers).filter(([, v]) => v?.trim()));
  const hasStory = longNote ? !!audio : !!said.what;

  async function submit() {
    if (!hasStory) return;
    setError(null);
    setJob(null);
    setStage("making");
    const fd = new FormData();
    // Same client_id on a retry: the API returns the kit it already made.
    fd.append("client_id", clientId.current);
    if (longNote && audio) fd.append("audio", audio, "voice.wav");
    else fd.append("answers", JSON.stringify(said));
    photos.forEach((p) => fd.append("photos", p, p.name));
    if (hours) fd.append("hours_of_work", hours);
    if (material) fd.append("material_cost", material);
    try {
      const res = await api.createKit(fd);
      setKitId(res.kit.id);
      if (res.job) setJob(res.job);
      else router.push(`/studio/kit/${res.kit.id}?new=1`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Poll the job for the Making screen.
  useEffect(() => {
    if (stage !== "making" || !job || job.status === "done" || job.status === "failed") return;
    // A failed poll sets a fresh copy, so the next one still runs: one dropped
    // request on a weak signal used to freeze this screen for good.
    const t = setTimeout(() => api.job(job.id).then(setJob).catch(() => setJob({ ...job })), 1100);
    return () => clearTimeout(t);
  }, [stage, job]);

  useEffect(() => {
    if (job?.status === "done" && kitId) {
      const done = `/studio/kit/${kitId}?new=1`;
      const t = setTimeout(async () => {
        try {
          const [kit, me] = await Promise.all([api.kit(kitId), api.profile().catch(() => null)]);
          // Without her hours and costs there is no price to set yet.
          if (kit.product?.price_floor == null) return router.push(done);
          setWage(me?.wage_per_hour);
          setMade(kit);
          setStage("price");
        } catch {
          router.push(done);
        }
      }, 900);
      return () => clearTimeout(t);
    }
  }, [job, kitId, router]);

  // Leaving mid-way loses the recording: ask first.
  useEffect(() => {
    if ((!audio && !Object.keys(answers).length) || stage === "making" || stage === "price") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    setUnsaved(true); // Setu warns her too
    return () => {
      window.removeEventListener("beforeunload", warn);
      setUnsaved(false);
    };
  }, [audio, answers, stage]);

  const back = () => setStage(stage === "details" ? "photos" : "speak");
  const asking = stage === "speak" && !longNote;
  const q = QUESTIONS[qi];

  return (
    <Shell
      glow={stage === "speak" || stage === "making"}
      back={stage === "speak" && !(asking && qi > 0) ? "/studio" : undefined}
      onBack={asking && qi > 0 ? () => setQi(qi - 1) : stage === "photos" || stage === "details" ? back : undefined}
      title={asking ? undefined : <One hi={HEAD[stage][0].split(" · ")[0]} en={HEAD[stage][0].split(" · ")[1]} />}
      subtitle={asking ? undefined : HEAD[stage][1]}
      listen={stage === "speak" ? undefined : SAY[stage]}
      right={<SetuButton />}
    >
      {stage !== "making" && !asking && (
        <div className="mb-6 mt-2 flex gap-1.5" aria-label={`Step ${stepIndex + 1} of 4`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
              <span
                className="block h-full rounded-full bg-[var(--clay)] transition-all duration-700"
                style={{ width: i <= stepIndex ? "100%" : "0%" }}
              />
            </span>
          ))}
        </div>
      )}

      {asking && (
        <>
          <VoiceQuestion
            key={q.field}
            field={q.field}
            hi={q.hi}
            en={q.en}
            value={answers[q.field] ?? ""}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.field]: v }))}
            onNext={() => (qi < QUESTIONS.length - 1 ? setQi(qi + 1) : setStage("photos"))}
            step={qi + 1}
            total={QUESTIONS.length}
            optional={qi > 0}
          />
          {qi === 0 && (
            <button className="kh-btn kh-btn-quiet mt-2 w-full text-sm" onClick={() => setLongNote(true)}>
              <Bi hi="एक ही बार में सब बोलना है?" en="Rather say it all in one voice note?" />
            </button>
          )}
        </>
      )}
      {stage === "speak" && longNote && (
        <>
          <Speak audio={audio} setAudio={setAudio} onNext={() => setStage("photos")} />
          <button className="kh-btn kh-btn-quiet mt-2 w-full text-sm" onClick={() => setLongNote(false)}>
            <Bi hi="एक-एक सवाल पूछिए" en="Ask me one question at a time" />
          </button>
        </>
      )}
      {stage === "photos" && <Photos photos={photos} setPhotos={setPhotos} onNext={() => setStage("details")} />}
      {stage === "details" && (
        <Details hours={hours} setHours={setHours} material={material} setMaterial={setMaterial} onNext={submit} />
      )}
      {stage === "price" && made && (
        <PriceStep kit={made} wage={wage} onDone={() => router.push(`/studio/kit/${made.id}?new=1`)} />
      )}
      {stage === "making" && (
        <div className="space-y-5 pt-4">
          <div className="relative mx-auto grid h-36 w-36 place-items-center">
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--line)" strokeWidth="5" />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="var(--clay)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={276.5}
                strokeDashoffset={276.5 * (1 - progress(job))}
                style={{ transition: "stroke-dashoffset .8s var(--ease-out)" }}
              />
            </svg>
            <span className="grid h-24 w-24 place-items-center rounded-full bg-[var(--surface)] shadow-[var(--shadow)]">
              {job?.status === "done" ? (
                <Check size={36} className="kh-pop text-[var(--sage)]" />
              ) : (
                <span className="num text-[1.8rem]">{Math.round(progress(job) * 100)}%</span>
              )}
            </span>
          </div>
          {job ? (
            <StepList steps={job.steps} />
          ) : (
            !error && <p className="text-center text-[var(--muted)]"><T k="भेज रहे हैं… · Uploading…" /></p>
          )}
          {job?.status === "failed" && <ErrorNote message={job.error || "Something went wrong while making your piece."} />}
          {error && <ErrorNote message={error} onRetry={submit} />}
          {(job?.status === "failed" || error) && (
            <>
            {job?.status === "failed" && (
              <button className="kh-btn kh-btn-primary w-full" onClick={submit}>
                <Bi hi="फिर कोशिश कीजिए" en="Try again with the same answers" />
              </button>
            )}
            <button className="kh-btn kh-btn-ghost w-full" onClick={() => { setQi(0); setStage("speak"); }}>
              <RotateCcw size={18} /> <T k="फिर से बोलिए · Record again" />
            </button>
            </>
          )}
        </div>
      )}
    </Shell>
  );
}

/* ---------- Set the price ---------- */

function PriceStep({ kit, wage, onDone }: { kit: Kit; wage?: number; onDone: () => void }) {
  const [current, setCurrent] = useState(kit);
  const ai = usePriceAdvice(kit.id, `new:${current.product?.price_floor}`);
  return <Price kit={current} ai={ai} wage={wage} step onChange={setCurrent} onDone={onDone} />;
}

function progress(job: Job | null) {
  if (!job || !job.steps.length) return 0.04;
  if (job.status === "done") return 1;
  return Math.max(0.04, job.steps.filter((s) => s.state === "done" || s.state === "skipped").length / job.steps.length);
}

/* ---------- Speak ---------- */

function Speak({
  audio,
  setAudio: setAudioRaw,
  onNext,
}: {
  audio: Blob | null;
  setAudio: (b: Blob | null) => void;
  onNext: () => void;
}) {
  const lang = useLang();
  const [line] = useBilingual(SAY.speak.hi, SAY.speak.en);
  const translated = useTranslation(SAY.speak.en);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(7).fill(0.15));
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const { saying, rec, ask, openMic, finish, drop } = useAsk({
    text: line,
    lang,
    ready: lang === "en" || lang === "hi" || translated !== null,
    answered: !!audio,
    onAnswer: keep,
    onMicError: () => setError("Allow the microphone, or upload a voice note below."),
    onCantRead: useCantRead(),
  });
  const setAudio = (b: Blob | null) => {
    player.current?.pause();
    player.current = null;
    setPlaying(false);
    setAudioRaw(b);
  };

  useEffect(() => {
    if (!rec) return;
    const started = Date.now();
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 80) {
        last = t;
        const l = rec.level();
        setLevels((prev) => prev.map((_, i) => Math.max(0.12, Math.min(1, l * (0.6 + 0.8 * Math.abs(Math.sin(t / 180 + i * 1.3)))))));
        setSeconds(Math.floor((Date.now() - started) / 1000));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [rec]);

  // Stop the mic and free the audio URL when leaving the screen.
  useEffect(
    () => () => {
      player.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  function start() {
    setError(null);
    setAudio(null);
    openMic();
  }

  async function keep(r: Recorder) {
    try {
      setAudio(await r.stop());
    } catch {
      setError("Could not read the recording. Please try again.");
    }
  }

  async function upload(file: File) {
    setError(null);
    drop();
    try {
      setAudio(file.type === "audio/wav" ? file : await toWav(file));
    } catch {
      setError("This audio file could not be read. Try a different one.");
    }
  }

  function togglePlay() {
    if (!audio) return;
    drop();
    if (!player.current) {
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(audio);
      player.current = new Audio(url.current);
      player.current.onended = () => setPlaying(false);
    }
    if (playing) {
      player.current.pause();
      setPlaying(false);
    } else {
      player.current.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  }

  const mm = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="flex min-h-[62dvh] flex-col">
      <div className="mb-4">
        <ListenButton on={saying !== null} onClick={() => (saying !== null ? drop() : ask(line))} label />
      </div>
      {/* What to talk about: quiet prompts she can glance at. */}
      <div className="kh-noscroll -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {PROMPTS.map((p, i) => (
          <span key={p.en} className="kh-rise kh-chip shrink-0 bg-[var(--surface)] py-2 shadow-[var(--shadow)]" style={vars({ "--i": i })}>
            <One hi={p.hi} en={p.en} />
          </span>
        ))}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-8">
        <p className="mb-6 text-lg font-medium" aria-live="polite">
          {rec ? <><One hi="सुन रहे हैं…" en="Listening…" /> {mm}</> : audio ? <>✓ <T k="रिकॉर्ड हो गया · Recorded" /></> : ""}
        </p>
        <div className="relative flex h-32 items-center gap-3" aria-hidden="true">
          <span
            className="kh-breathe pointer-events-none absolute -inset-x-28 -inset-y-16 -z-0 rounded-full transition-opacity duration-700"
            style={{
              background:
                "radial-gradient(45% 60% at 30% 50%, rgba(238,122,60,.75), transparent 70%), radial-gradient(45% 60% at 72% 50%, rgba(244,182,198,.9), transparent 70%)",
              filter: "blur(28px)",
              opacity: rec ? 0.95 : audio ? 0.5 : 0.35,
            }}
          />
          {levels.map((l, i) => (
            <span
              key={i}
              className="kh-bar relative w-4 rounded-full"
              style={{
                height: "128px",
                transform: `scaleY(${rec ? l : audio ? 0.25 + 0.2 * Math.abs(Math.sin(i)) : 0.3 + 0.45 * Math.abs(Math.sin(i * 1.7))})`,
                background: "linear-gradient(rgba(255,255,255,.95), rgba(255,255,255,.6))",
                boxShadow: rec ? "0 0 24px rgba(255,255,255,.9)" : "0 0 12px rgba(255,255,255,.6)",
              }}
            />
          ))}
        </div>
      </div>

      {audio && !rec && (
        <div className="kh-pop mb-5 flex gap-2">
          <button className="kh-btn kh-btn-ghost flex-1" onClick={togglePlay}>
            {playing ? <Pause size={18} /> : <Play size={18} />} <T k="सुनिए · Listen" />
          </button>
          <button className="kh-btn kh-btn-ghost" onClick={start}>
            <RotateCcw size={18} /> <One hi="फिर से" en="Again" />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorNote message={error} />
        </div>
      )}

      {audio && !rec ? (
        <button className="kh-btn kh-btn-primary kh-btn-lg w-full" onClick={onNext}>
          <T k="आगे · Next" /> <ArrowRight size={20} />
        </button>
      ) : (
        <div className="flex flex-col items-center">
          <button
            onClick={rec ? finish : start}
            aria-label={rec ? "Stop recording · रोकें" : "Start recording · बोलना शुरू करें"}
            className={`relative isolate grid h-24 w-24 place-items-center rounded-full text-white transition-transform duration-200 active:scale-95 ${
              rec ? "kh-rings bg-[var(--clay)]" : "bg-[var(--clay)] shadow-[0_18px_40px_-12px_rgba(194,73,26,0.8)] hover:scale-105"
            }`}
          >
            <span className="absolute -inset-4 -z-10 rounded-full bg-[var(--clay-bright)] opacity-15" />
            {rec ? <Square size={30} fill="currentColor" /> : <Mic size={38} />}
          </button>
          <p className="display mt-4 text-xl">{rec ? <One hi="रोकने के लिए दबाइए" en="Tap to stop" /> : <One hi="दबाकर बोलिए" en="Tap and speak" />}</p>
          <p className="text-sm text-[var(--muted)]">{rec ? "Tap to stop · up to 2 minutes" : "Tap and speak in any language"}</p>
          {rec && (
            <button type="button" className="kh-btn kh-btn-quiet mt-1 text-sm" onClick={drop}>
              <X size={16} /> <Bi hi="रहने दीजिए" en="Not now" />
            </button>
          )}
          {!rec && (
            <label className="kh-btn kh-btn-quiet mt-2 cursor-pointer text-sm">
              <Upload size={15} /> Or upload a voice note
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) upload(f);
                }}
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Photos ---------- */

const MAX_PHOTO_MB = 20;

function Photos({ photos, setPhotos, onNext }: { photos: File[]; setPhotos: (f: File[]) => void; onNext: () => void }) {
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const [error, setError] = useState<string | null>(null);

  const [preparing, setPreparing] = useState(false);

  const add = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    setPreparing(true);
    // Some phones give HEIC photos no type at all, so go by the name too.
    const photosOnly = list.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name));
    const small = await Promise.all(photosOnly.slice(0, 3 - photos.length).map(shrinkPhoto));
    const ok = small.filter((f) => f.size <= MAX_PHOTO_MB * 1024 * 1024);
    setPreparing(false);
    setError(ok.length < Math.min(list.length, 3 - photos.length) ? `Some files were skipped: photos only, up to ${MAX_PHOTO_MB} MB each.` : null);
    setPhotos([...photos, ...ok].slice(0, 3));
  };

  const tips = [
    { hi: "पूरी चीज़, सामने से", en: "The whole piece" },
    { hi: "पास से बारीक काम", en: "The fine detail" },
    { hi: "हाथ में या इस्तेमाल में", en: "In your hand" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) =>
          urls[i] ? (
            <div key={urls[i]} className="kh-pop relative aspect-[3/4] overflow-hidden rounded-[20px] shadow-[var(--shadow)]" style={vars({ "--i": i })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[i]} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              {i === 0 && <span className="kh-tag kh-tag-clay absolute bottom-2 left-2"><T k="मुख्य · Main" /></span>}
              <button
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"
                onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <label
              key={`empty-${i}`}
              className={`kh-rise flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed p-2 text-center transition ${
                i === photos.length
                  ? "cursor-pointer border-[var(--clay)]/50 bg-[var(--clay-soft)] hover:border-[var(--clay)]"
                  : "border-[var(--line-strong)] bg-[var(--surface)] opacity-60"
              }`}
              style={vars({ "--i": i })}
            >
              <span className={`grid h-11 w-11 place-items-center rounded-full ${i === photos.length ? "bg-[var(--clay)] text-white" : "bg-[var(--sand)] text-[var(--muted)]"}`}>
                <Plus size={18} />
              </span>
              <span className="text-[0.8rem] leading-tight"><One hi={tips[i].hi} en={tips[i].en} /></span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={i !== photos.length || preparing}
                onChange={(e) => {
                  add(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          ),
        )}
      </div>
      {/* The tiles open the gallery; `capture` opens the camera straight away. */}
      {photos.length < 3 && (
        <label className="kh-btn kh-btn-ghost w-full cursor-pointer">
          <Camera size={18} /> <Bi hi="अभी फ़ोटो खींचिए" en="Take a photo now" />
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={preparing}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      )}
      <p className="kh-well px-4 py-3 text-[0.95rem] text-[var(--muted)]">
        <Bi hi="दिन की रोशनी में, खिड़की के पास। एक फ़ोटो भी काफ़ी है।" en="Daylight near a window works best. One photo is enough." />
      </p>
      {error && <ErrorNote message={error} />}
      <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={!photos.length} onClick={onNext}>
        <T k="आगे · Next" /> <ArrowRight size={20} />
      </button>
    </div>
  );
}

/* ---------- Hours and cost ---------- */

const HOURS = ["2", "4", "8", "12", "24", "40"];

function Details({
  hours,
  setHours,
  material,
  setMaterial,
  onNext,
}: {
  hours: string;
  setHours: (s: string) => void;
  material: string;
  setMaterial: (s: string) => void;
  onNext: () => void;
}) {
  return (
    <div className="space-y-7">
      <div className="kh-rise">
        <p className="kh-label">
          <T k="कितने घंटे लगे? · Hours of work" />
        </p>
        <div className="grid grid-cols-4 gap-2">
          {HOURS.map((h, i) => (
            <button
              key={h}
              onClick={() => setHours(h)}
              aria-pressed={hours === h}
              className={`kh-pop min-h-[54px] rounded-[16px] border text-lg font-semibold transition ${
                hours === h ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--line-strong)] bg-[var(--surface)]"
              }`}
              style={vars({ "--i": i })}
            >
              {h}
            </button>
          ))}
          <input
            inputMode="decimal"
            aria-label="Other number of hours"
            placeholder="Other"
            className="kh-input col-span-2 min-h-[54px] text-center text-lg"
            value={HOURS.includes(hours) ? "" : hours}
            onChange={(e) => setHours(asciiDigits(e.target.value).replace(/[^\d.]/g, "").slice(0, 5))}
          />
        </div>
      </div>
      <div className="kh-rise" style={vars({ "--i": 2 })}>
        <label htmlFor="material" className="kh-label">
          <T k="सामान की लागत · Cost of materials" />
        </label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-[var(--muted)]">₹</span>
          <input
            id="material"
            inputMode="numeric"
            className="kh-input pl-10 text-xl"
            placeholder="300"
            value={material}
            onChange={(e) => setMaterial(asciiDigits(e.target.value).replace(/\D/g, "").slice(0, 7))}
          />
        </div>
      </div>
      <div className="kh-rise flex gap-3 rounded-[20px] bg-[var(--sage-soft)] p-4 text-[var(--sage)]" style={vars({ "--i": 3 })}>
        <ShieldCheck size={22} className="shrink-0" />
        <p className="text-[0.98rem]">
          <b><One hi="आपकी मज़दूरी पक्की।" en="Your wage is safe." /></b> Your hours and costs set a floor. The price can never go below your fair wage.
        </p>
      </div>
      <div className="space-y-1">
        <button className="kh-btn kh-btn-primary kh-btn-lg w-full" onClick={onNext}>
          <T k="बनाइए · Make it" /> <ArrowRight size={20} />
        </button>
        <button className="kh-btn kh-btn-quiet w-full" onClick={onNext}>
          <T k="बाद में बताऊँगी · Skip for now" />
        </button>
      </div>
    </div>
  );
}
