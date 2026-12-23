"use client";

/**
 * The guided camera: someone standing next to her, saying what to film.
 *
 * One shot at a time. The shot is read aloud over the live camera with a line
 * to match, one tap starts a 3-2-1, the filming stops by itself, and she keeps
 * it or films it again. When the camera cannot open here, the same steps go on
 * with the phone's own camera.
 */
import { Check, Clapperboard, Loader2, RotateCcw, SkipForward, SwitchCamera, Video, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ListenButton, One, useCantRead, useOne } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import type { ShotPlan } from "@/lib/katha/api";
import { beep, type Facing, film, openCamera, openMic, readyBeeps } from "@/lib/katha/camera";
import { HOLD, SAY } from "@/lib/katha/reel-guide";
import { useReadAloud } from "@/lib/katha/speech";

/** Extra filmed around each shot: the server leaves out the very first and last moment. */
const EDGE_S = 0.8;
const COUNT_MS = 900;

type Step = "tell" | "count" | "film" | "check" | "done";
type Take = { file: File; recorded: boolean };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FilmGuide({
  shots,
  start,
  filmed,
  videos,
  sound,
  onKeep,
  onClose,
  onMake,
}: {
  shots: ShotPlan[];
  /** The shot to begin with. */
  start: number;
  /** Shots that already have a clip or a photo. */
  filmed: string[];
  /** The ones among them that are videos: a reel needs two. */
  videos: string[];
  /** Whether the sound of the videos stays in the reel. */
  sound: boolean;
  onKeep: (shot: ShotPlan, take: Take) => void;
  onClose: () => void;
  onMake: () => void;
}) {
  const one = useOne();
  const lang = useLang();
  const { on, toggle, read, stop: hush } = useReadAloud(useCantRead());
  const [at, setAt] = useState(start);
  const [step, setStep] = useState<Step>("tell");
  const [count, setCount] = useState(3);
  const [part, setPart] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [oneMore, setOneMore] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [camera, setCamera] = useState<MediaStream | "off" | null>(null);
  const [away, setAway] = useState(false);
  const run = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const shot = shots[at];
  const hold = HOLD[shot.kind];
  // She films her own face with the front camera, everything else with the back one.
  const facing: Facing = (shot.kind === "maker") !== flipped ? "user" : "environment";

  /* ---------- The camera ---------- */
  useEffect(() => {
    if (away) return;
    let gone = false;
    let stream: MediaStream | null = null;
    openCamera(facing)
      .then((s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        setCamera(s);
      })
      .catch(() => !gone && setCamera("off"));
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      setCamera(null);
    };
  }, [facing, away]);

  const live = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && camera instanceof MediaStream) el.srcObject = camera;
    },
    [camera],
  );

  // A call or another app takes the camera: drop the half shot, start it again after.
  useEffect(() => {
    const changed = () => {
      setAway(document.hidden);
      if (!document.hidden) return;
      hush();
      if (run.current) {
        run.current.abort();
        run.current = null;
        setStep("tell");
      }
    };
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, [hush]);
  useEffect(() => () => run.current?.abort(), []);

  /* ---------- The voice ---------- */
  const lines = {
    tell: [
      oneMore && one(SAY.more.hi, SAY.more.en),
      one(shot.prompt_hi, shot.prompt_en),
      hold && one(hold.hi, hold.en),
      camera === "off" && one(SAY.noCamera.hi, SAY.noCamera.en),
    ],
    check: [one(SAY.check.hi, SAY.check.en)],
    done: [one(SAY.done.hi, SAY.done.en)],
    count: [],
    film: [],
  }[step].filter(Boolean) as string[];
  // Each line ends with its own full stop, or the next one runs into it.
  const spoken = lines.map((l) => (/[.!?।۔]$/.test(l) ? l : `${l}.`)).join(" ");
  const opening = camera === null;
  useEffect(() => {
    // Wait for the camera, so the picture and the words come together.
    if (!spoken || opening || away) return;
    const t = setTimeout(() => read(spoken, lang), 0);
    return () => {
      clearTimeout(t);
      hush();
    };
  }, [spoken, lang, opening, away, read, hush]);

  /* ---------- One shot ---------- */
  async function go() {
    if (!(camera instanceof MediaStream)) return;
    hush();
    readyBeeps();
    const mine = new AbortController();
    run.current = mine;
    setTake(null);
    setPart(0);
    setStep("count");
    const mic = sound ? openMic() : Promise.resolve(null);
    try {
      for (const n of [3, 2, 1]) {
        setCount(n);
        beep();
        await wait(COUNT_MS);
        if (mine.signal.aborted) return;
      }
      const track = await mic;
      if (mine.signal.aborted) return;
      setStep("film");
      const file = await film(camera, track, shot.seconds + EDGE_S, { signal: mine.signal, onProgress: setPart });
      if (!file) return;
      beep(990, 260);
      setTake({ file, recorded: true });
      setStep("check");
    } catch (e) {
      console.warn("filming failed", e);
      setCamera("off");
      setStep("tell");
    } finally {
      mic.then((t) => t?.stop());
      if (run.current === mine) run.current = null;
    }
  }

  /** On to the next shot without a clip. A reel needs two videos, so with
   *  fewer it goes back to a shot that has none, and says why. */
  function move(videosNow: string[]) {
    setTake(null);
    setFlipped(false);
    const next = shots.findIndex((s, i) => i > at && !filmed.includes(s.key));
    const short = next < 0 && videosNow.length < 2;
    setOneMore(short);
    if (next < 0 && !short) return setStep("done");
    const back = shots.findIndex((s, i) => i !== at && !videosNow.includes(s.key));
    setAt(short ? Math.max(back, 0) : next);
    setStep("tell");
  }

  function keep() {
    if (!take) return;
    onKeep(shot, take);
    const others = videos.filter((k) => k !== shot.key);
    move(take.file.type.startsWith("video/") ? [...others, shot.key] : others);
  }

  /* ---------- Keyboard and focus ---------- */
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, []);

  const busy = step === "count" || step === "film";
  // Icon over words, and the words may wrap: "Keep this" is three times as long in Tamil.
  const big = "kh-btn min-h-[76px] min-w-0 basis-0 flex-col gap-1 whitespace-normal rounded-[22px] px-2 py-2.5 text-center text-[1.05rem] leading-tight [overflow-wrap:anywhere]";
  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={one("वीडियो बनाना शुरू करें", "Start filming")}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-0 z-50 flex justify-center bg-black outline-none"
    >
      <div className="relative flex w-full max-w-[460px] flex-col justify-between overflow-hidden text-white">
        {step === "check" && take ? (
          <Replay file={take.file} />
        ) : camera instanceof MediaStream && step !== "done" ? (
          <>
            <video
              ref={live}
              autoPlay
              muted
              playsInline
              className="absolute inset-0 h-full w-full object-cover"
              style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
            />
            <FrameLine kind={shot.kind} />
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-[var(--kattha-deep)]">
            {step === "done" ? (
              <Check size={120} className="kh-pop text-[var(--gold)]" />
            ) : camera === null ? (
              <Loader2 size={44} className="kh-spin text-[var(--gold)]" />
            ) : (
              <Video size={72} className="text-[var(--gold)]" />
            )}
          </div>
        )}

        <div className="relative bg-gradient-to-b from-black/85 via-black/70 to-transparent px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="mb-3 flex items-center gap-3">
            <button type="button" className="kh-icon-btn" onClick={onClose} aria-label={one("बंद करें", "Close")}>
              <X size={22} />
            </button>
            <div className="flex flex-1 gap-1.5" role="img" aria-label={`${at + 1}/${shots.length}`}>
              {shots.map((s, i) => (
                <span
                  key={s.key}
                  className={`h-1.5 flex-1 rounded-full ${filmed.includes(s.key) ? "bg-[var(--haldi)]" : i === at && step !== "done" ? "bg-white" : "bg-white/30"}`}
                />
              ))}
            </div>
            {!busy && <ListenButton on={on} onClick={() => toggle(spoken, lang)} />}
          </div>
          {step === "film" ? (
            <p dir="auto" className="text-center text-[1.35rem] font-bold leading-snug">{one(shot.prompt_hi, shot.prompt_en)}</p>
          ) : (
            lines.map((l, i) => (
              <p key={i} dir="auto" className={i === 0 ? "text-[1.35rem] font-bold leading-snug" : "mt-1.5 text-[1.05rem] leading-snug"}>
                {l}
              </p>
            ))
          )}
        </div>

        {step === "count" && (
          <div aria-live="assertive" className="pointer-events-none absolute inset-0 grid place-items-center">
            <span key={count} className="kh-pop text-[9rem] font-extrabold leading-none [text-shadow:0_4px_24px_rgb(0_0_0/0.7)]">
              {count}
            </span>
          </div>
        )}

        <div className="relative bg-gradient-to-t from-black/85 via-black/60 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-12">
          {step === "tell" && (
            <div className="space-y-3">
              {camera !== "off" && (
                <div className="flex justify-end">
                  <button type="button" className="kh-icon-btn" onClick={() => setFlipped((f) => !f)} aria-label={one("कैमरा पलटें", "Turn the camera round")}>
                    <SwitchCamera size={22} />
                  </button>
                </div>
              )}
              <div className="flex gap-3">
                <button type="button" className={`${big} kh-btn-ghost grow-[2] bg-white`} onClick={() => move(videos)}>
                  <SkipForward size={20} /> <One hi="छोड़ें" en="Skip this" />
                </button>
                {camera === "off" ? (
                  <label className={`${big} kh-btn-primary grow-[3] cursor-pointer`}>
                    <Video size={24} /> <One hi="वीडियो बनाएँ" en="Record video" />
                    <input
                      type="file"
                      accept="video/*"
                      capture={facing}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        setTake({ file, recorded: false });
                        setStep("check");
                      }}
                    />
                  </label>
                ) : (
                  <button type="button" className={`${big} kh-btn-primary grow-[3]`} disabled={camera === null} onClick={go}>
                    <Video size={24} /> <One hi="शुरू करें" en="Start now" />
                  </button>
                )}
              </div>
            </div>
          )}
          {step === "film" && (
            <div className="flex items-center gap-3 pb-4">
              <span className="h-5 w-5 rounded-full bg-[#ff3b30]" />
              <div role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} className="h-3 flex-1 overflow-hidden rounded-full bg-white/35">
                <div className="h-full rounded-full bg-[#ff3b30]" style={{ width: `${part * 100}%` }} />
              </div>
              <b className="w-7 text-right text-2xl tabular-nums">{Math.max(1, Math.ceil(shot.seconds * (1 - part)))}</b>
            </div>
          )}
          {step === "check" && (
            <div className="flex gap-3">
              <button type="button" className={`${big} kh-btn-ghost grow bg-white`} onClick={() => { setTake(null); setStep("tell"); }}>
                <RotateCcw size={22} /> <One hi="फिर से" en="Film again" />
              </button>
              <button type="button" className={`${big} kh-btn-primary grow`} onClick={keep}>
                <Check size={24} /> <One hi="यह रखें" en="Keep this" />
              </button>
            </div>
          )}
          {step === "done" && (
            <button type="button" className={`${big} kh-btn-primary w-full`} onClick={onMake}>
              <Clapperboard size={24} /> <One hi="रील बनाओ" en="Make the reel" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** What she just filmed, playing round and round. */
function Replay({ file }: { file: File }) {
  const show = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return;
      const url = URL.createObjectURL(file);
      el.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return <video ref={show} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" />;
}

/** The line on the camera to fit the work into. Drawn on a 90x160 upright frame. */
function FrameLine({ kind }: { kind: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 90 160"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      stroke="#fff"
      strokeWidth={1}
      strokeDasharray="3.5 3"
      strokeLinecap="round"
      style={{ filter: "drop-shadow(0 0 1.5px rgb(0 0 0 / 0.75))" }}
    >
      {kind === "detail" ? (
        <circle cx={45} cy={86} r={32} />
      ) : kind === "maker" ? (
        <path d="M45 52c-11 0-17 8-17 19s7 21 17 21 17-10 17-21-6-19-17-19zM14 126c2-17 14-25 31-25s29 8 31 25" />
      ) : kind === "piece" ? (
        <path d="M24 62h42a4 4 0 0 1 4 4v36a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V66a4 4 0 0 1 4-4zM22 114c10 9 36 9 46 0m-6-.5 6 .5-.5 6" />
      ) : (
        <rect x={10} y={52} width={70} height={68} rx={6} />
      )}
    </svg>
  );
}
