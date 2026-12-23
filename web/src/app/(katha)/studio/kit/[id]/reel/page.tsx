"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Clapperboard, Download, Film, Hammer, Hand, Image as ImageIcon, Info, Loader2, Music, Rotate3d, ScanSearch, Scissors, UserRound, Video, Volume2, VolumeX, X } from "lucide-react";

import { FilmGuide } from "@/components/katha/film-guide";
import { ErrorNote, Listen, One, Shell, Skeleton, StepList, T, useCantRead, useOne, useToast, vars } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import { api, downloadUrl, type Reel } from "@/lib/katha/api";
import { forgetClips, keepClip, keptClips } from "@/lib/katha/clip-store";
import { HOLD, INTRO, SAY } from "@/lib/katha/reel-guide";
import { shrinkVideo } from "@/lib/katha/shrink";
import { useReadAloud } from "@/lib/katha/speech";

/* The reel is optional and separate from the kit. A photo already makes a
   good listing; a reel is for artisans who want to show the making. She films
   short clips to a shot list, we cut them into a 9:16 reel with her captions,
   her voice and her passport QR at the end. Three photos never make a reel. */

type Templates = Awaited<ReturnType<typeof api.reelTemplates>>;
/* Music is added to every reel. The one thing she decides is whether the sound
   recorded in her videos stays. */
const SOUND = [
  { id: "mix", icon: Volume2, hi: "वीडियो की आवाज़ रखें", en: "Keep video sound" },
  { id: "voice", icon: VolumeX, hi: "वीडियो की आवाज़ हटाएँ", en: "Remove video sound" },
];

/** What the server says when a reel fails, in both of the app's own languages. */
const FAILURES: Record<string, string> = {
  "Making the reel stopped halfway. Please try again.": "रील बीच में रुक गई। फिर से कोशिश करें।",
  "The reel could not be made from these clips. Try filming again.": "इन वीडियो से रील नहीं बनी। फिर से वीडियो बनाइए।",
  "One of the clips could not be read. Please film it again.": "एक वीडियो नहीं खुला। उसे फिर से बनाइए।",
  "Something went wrong making the reel.": "रील बनाने में गड़बड़ हो गई।",
};

const OTHER = "Something went wrong making the reel.";

/** The server refuses anything larger (MAX_CLIP_BYTES in routes/reels.py). */
const MAX_CLIP = 40 * 1024 * 1024;

/* A clip starts shrinking the moment it is added, while she films the next
   one, so the last button has little left to wait for. */
type Clip = { file: File; small: Promise<File>; part: number; done: boolean; stop: AbortController };

export default function ReelStudio() {
  const one = useOne();
  const lang = useLang();
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [templates, setTemplates] = useState<Templates | null>(null);
  const [template, setTemplate] = useState("making_of");
  const [audio, setAudio] = useState("mix");
  const [reel, setReel] = useState<Reel | null>(null);
  const [clips, setClips] = useState<Record<string, Clip>>({});
  // One at a time: two 4K clips at once are too much for a small phone.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The guided camera, and the shot it opened on.
  const [guide, setGuide] = useState<number | null>(null);
  // She is here to see it finish, so it is announced.
  const [waited, setWaited] = useState(false);
  const reelId = reel?.id;
  const filming = reel?.status === "planned" || reel?.status === "failed";

  useEffect(() => {
    Promise.all([api.reelTemplates(), api.reels(id).catch(() => [] as Reel[])])
      .then(async ([t, rs]) => {
        // Drafts pile up each time a story is picked, so the newest row is not
        // the reel: a finished or running one comes before any draft.
        const made = rs.find((r) => r.status !== "planned");
        const draft = rs.find((r) => r.status === "planned");
        // Half filmed: she came back to finish it, not to see the last one.
        const begun = draft && made?.status !== "rendering" && Object.keys(await keptClips(draft.id)).length > 0;
        const latest = !begun && made && (made.status !== "failed" || made.can_retry) ? made : draft;
        if (latest) {
          setReel(latest);
          setTemplate(latest.template);
          setAudio(latest.audio_mode);
        } else {
          setReel(await api.planReel(id, "making_of", "mix"));
        }
        setTemplates(t);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  // Poll the render job.
  useEffect(() => {
    if (reel?.status !== "rendering") return;
    // A failed poll sets a fresh copy, so the next one still runs: one dropped
    // request on a weak signal used to freeze this screen for good.
    const t = setTimeout(() => {
      setWaited(true);
      api.reel(reel.id).then(setReel).catch(() => setReel({ ...reel }));
    }, 1300);
    return () => clearTimeout(t);
  }, [reel]);

  // Clips she filmed before a call, a reload or the back button.
  useEffect(() => {
    if (!reelId || !filming) return;
    let gone = false;
    keptClips(reelId).then((kept) => {
      if (gone || !Object.keys(kept).length) return;
      const back = Object.entries(kept).map(([key, file]): [string, Clip] => [
        key,
        { file, small: Promise.resolve(file), part: 1, done: true, stop: new AbortController() },
      ]);
      setClips((now) => ({ ...Object.fromEntries(back), ...now }));
    });
    return () => {
      gone = true;
    };
  }, [reelId, filming]);

  const shots = useMemo(
    () => reel?.plan.shots ?? templates?.templates[template]?.shots.map((s) => ({ ...s, caption: "" })) ?? [],
    [reel, templates, template],
  );
  const added = Object.values(clips);
  const videos = Object.keys(clips).filter((k) => clips[k].file.type.startsWith("video/"));
  const videoCount = videos.length;
  const ready = videoCount >= 2;
  // How far the shrinking is, over all her clips.
  const prepared = added.length ? Math.floor((added.reduce((sum, c) => sum + (c.done ? 1 : c.part), 0) / added.length) * 100) : 100;

  function addClip(key: string, seconds: number, file: File, recorded = false) {
    clips[key]?.stop.abort();
    const stop = new AbortController();
    const update = (change: Partial<Clip>) =>
      setClips((all) => (all[key]?.file === file ? { ...all, [key]: { ...all[key], ...change } } : all));
    const small = queue.current.then(() =>
      stop.signal.aborted
        ? file
        : shrinkVideo(file, { seconds, recorded, signal: stop.signal, onProgress: (part) => update({ part }) }),
    );
    queue.current = small.then((f) => {
      update({ done: true });
      if (reelId && !stop.signal.aborted) keepClip(reelId, key, f);
    });
    setClips((all) => ({ ...all, [key]: { file, small, part: 0, done: false, stop } }));
  }

  function clearClips() {
    added.forEach((c) => c.stop.abort());
    setClips({});
  }

  function removeClip(key: string) {
    clips[key]?.stop.abort();
    if (reelId) forgetClips(reelId, key);
    setClips((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
  }

  async function plan(t: string) {
    if (t === template && reel?.status === "planned") return;
    setTemplate(t);
    clearClips();
    setError(null);
    try {
      setReel(await api.planReel(id, t, audio));
    } catch (e) {
      setError((e as Error).message);
    }
  }


  async function render() {
    if (!reel) return;
    setBusy(true);
    setError(null);
    const chosen = shots.filter((s) => clips[s.key]);
    const originals = chosen.map((s) => clips[s.key].file);
    try {
      const fd = new FormData();
      for (const s of chosen) {
        const small = await clips[s.key].small;
        if (small.size > MAX_CLIP) {
          const n = shots.indexOf(s) + 1;
          setError(`${n}. ${one("यह वीडियो बहुत बड़ा है। इसे छोटा करके, 1080p पर फिर से बनाइए।", "This video is too big. Film a shorter one, with the camera set to 1080p.")}`);
          return;
        }
        fd.append("clips", small, small.name);
        fd.append("shot_keys", s.key);
      }
      fd.append("audio_mode", audio);
      // Keeping the clips as filmed is extra: it never holds up or fails a reel.
      const targets = await api.reelOriginals(reel.id, originals).catch(() => []);
      setReel(await api.renderReel(reel.id, fd));
      // The server has them now, and can make the reel again from its own copy.
      forgetClips(reel.id);
      targets.forEach((t, i) => {
        if (t.url) fetch(t.url, { method: "PUT", body: originals[i], headers: { "content-type": originals[i].type } }).catch(() => {});
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    if (!reel) return;
    setBusy(true);
    setError(null);
    try {
      setReel(await api.retryReel(reel.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!templates)
    return (
      <Shell back={`/studio/kit/${id}`} title="रील · Reel">
        {error ? <ErrorNote message={error} /> : <Skeleton className="h-96" />}
      </Shell>
    );

  /* ---------- Finished ---------- */
  if (reel?.status === "ready" && reel.video_url)
    return (
      <Shell back={`/studio/kit/${id}`} title="रील तैयार! · Reel ready" subtitle={`${reel.seconds?.toFixed(0) ?? ""} s · 9:16`} listen={SAY.ready}>
        <div className="kh-pop mx-auto mt-2 w-[260px] overflow-hidden rounded-[28px] border-[6px] border-[var(--ink)] bg-black shadow-[var(--shadow-lg)]">
          <ReelVideo src={reel.video_url} poster={reel.poster_url} announce={waited} />
        </div>
        <div className="mt-5 space-y-2">
          <a href={downloadUrl(reel.video_url)} download className="kh-btn kh-btn-primary kh-btn-lg w-full">
            <Download size={20} /> <T k="फ़ोन में रखें · Save to phone" />
          </a>
          <Link href={`/studio/kit/${id}#share`} className="kh-btn kh-btn-dark w-full" onClick={() => toast("रील आपकी पोस्ट में लग गई · Reel added to your posts")}>
            <Check size={18} /> <T k="पोस्ट में लगाएँ · Use in my posts" />
          </Link>
          <button className="kh-btn kh-btn-ghost w-full" onClick={() => { setReel(null); setWaited(false); plan(template); }}>
            <Clapperboard size={18} /> <T k="दूसरी रील · Make another" />
          </button>
        </div>
      </Shell>
    );

  /* ---------- Rendering ---------- */
  if (reel?.status === "rendering")
    return (
      <Shell back={`/studio/kit/${id}`} title={<One hi="रील बन रही है…" en="Making your reel…" />} subtitle={<One hi="कुछ मिनट लगेंगे। आप बाद में भी आ सकते हैं।" en="A few minutes. You can come back later." />}>
        <div className="kh-rise relative mx-auto my-4 grid h-40 w-24 place-items-center overflow-hidden rounded-2xl bg-[var(--kattha)]">
          <Film size={40} className="text-[var(--gold)]" />
          <span className="kh-shimmer absolute inset-0 opacity-20" />
        </div>
        {reel.job ? <StepList steps={reel.job.steps} /> : <Skeleton className="h-48" />}
      </Shell>
    );

  /* ---------- Plan and film ---------- */
  return (
    <>
    <Shell back={`/studio/kit/${id}`} title="रील बनाइए · Make a reel" subtitle={<One hi="ज़रूरी नहीं है। आपकी फ़ोटो वाली लिस्टिंग तैयार है।" en="Optional. Your photo listing is already done." />} listen={INTRO}>
      {!templates.available && (
        <div className="kh-rise mb-4 flex gap-3 rounded-[20px] bg-[var(--haldi-soft)] p-4 text-[0.95rem] text-[#7a4b05]">
          <Info size={20} className="shrink-0" />
          <One hi="अभी रील नहीं बन सकती। थोड़ी देर बाद कोशिश करें।" en="Reels cannot be made right now. Try again later." />
        </div>
      )}
      {reel?.status === "failed" && (
        <div className="mb-4">
          <ErrorNote message={one(FAILURES[reel.error ?? ""] ?? FAILURES[OTHER], reel.error || OTHER)} />
          {reel.can_retry && (
            <>
              <button className="kh-btn kh-btn-dark kh-btn-lg mt-3 w-full" disabled={busy} onClick={retry}>
                {busy ? <Loader2 className="kh-spin" /> : <Clapperboard />} <T k="फिर से कोशिश करें · Try again" />
              </button>
              <p className="mt-2 text-center text-sm text-[var(--muted)]">
                <One hi="आपके वीडियो सेव हैं। इस बार क्वालिटी थोड़ी हल्की होगी।" en="Your videos are saved. This try is a little lighter in quality." />
              </p>
            </>
          )}
        </div>
      )}

      <p className="mb-2 mt-1 font-semibold"><T k="कैसी रील? · Choose a story" /></p>
      <div className="mb-5 grid gap-2">
        {Object.entries(templates.templates).map(([key, t], i) => (
          <button
            key={key}
            onClick={() => plan(key)}
            aria-pressed={template === key}
            className={`kh-pop flex min-h-[56px] items-center justify-between gap-3 rounded-[20px] border px-4 py-2.5 text-left transition ${
              template === key ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--line-strong)] bg-[var(--surface)]"
            }`}
            style={vars({ "--i": i })}
          >
            <span className="text-[1.05rem] font-semibold leading-tight">{one(t.title_hi, t.title_en)}</span>
            <span className="flex shrink-0 items-center gap-1 text-sm opacity-75"><Video size={13} /> {t.shots.length}</span>
          </button>
        ))}
      </div>

      <button className="kh-btn kh-btn-primary kh-btn-lg min-h-[68px] w-full whitespace-normal leading-tight" disabled={!reel || busy || !templates.available} onClick={() => setGuide(Math.max(shots.findIndex((s) => !clips[s.key]), 0))}>
        <Video size={24} className="shrink-0" /> {added.length ? <One hi="आगे के वीडियो बनाएँ" en="Film the next one" /> : <One hi="वीडियो बनाना शुरू करें" en="Start filming" />}
      </button>
      <p className="mb-5 mt-2 text-center text-sm text-[var(--muted)]">
        <One hi="हम बोलकर बताएँगे कि क्या करना है।" en="We will tell you aloud what to do." />
      </p>

      <p className="mb-1 font-semibold"><T k="ये शॉट लीजिए · Film these shots" /></p>
      <p className="mb-2 text-sm text-[var(--muted)]">
        <One hi="फ़ोन सीधा खड़ा रखें। छोटे वीडियो काफ़ी हैं।" en="Hold the phone upright. Short videos are enough." />
      </p>
      <ol className="space-y-3">
        {shots.map((s, i) => {
          const f = clips[s.key];
          const hold = HOLD[s.kind];
          return (
            <li key={`${template}-${s.key}`} className="kh-rise kh-card overflow-hidden" style={vars({ "--i": i })}>
              <div className="flex gap-3 p-3">
                <FrameHint kind={s.kind} n={i + 1} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-tight">{one(s.prompt_hi, s.prompt_en)}</p>
                  {hold && <p className="mt-1 text-sm leading-snug text-[var(--muted)]">{one(hold.hi, hold.en)}</p>}
                  <div className="mt-2">
                    <Listen lang={lang} label text={[one(s.prompt_hi, s.prompt_en), hold && one(hold.hi, hold.en)].filter(Boolean).join(". ")} />
                  </div>
                </div>
              </div>
              {f ? (
                <ClipPreview clip={f} onRemove={() => removeClip(s.key)} />
              ) : (
                <div className="grid grid-cols-2 border-t border-[var(--line)]">
                  <button type="button" disabled={!reel || busy} onClick={() => setGuide(i)} className="flex min-h-[52px] items-center justify-center gap-2 px-2 py-1.5 text-[0.95rem] font-semibold leading-tight text-[var(--clay)] hover:bg-[var(--sand)]">
                    <Video size={18} className="shrink-0" /> <One hi="वीडियो बनाएँ" en="Record video" />
                  </button>
                  <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 border-l border-[var(--line)] text-sm text-[var(--muted)] hover:bg-[var(--sand)]">
                    <ImageIcon size={16} /> <One hi="गैलरी से" en="From gallery" />
                    <input
                      type="file"
                      accept="video/*,image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) addClip(s.key, s.seconds, f);
                      }}
                    />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 rounded-[24px] border-2 border-[var(--ink)] bg-[var(--surface)] p-4">
        <p className="flex items-center gap-2 text-[1.15rem] font-semibold">
          <Music size={22} className="text-[var(--clay)]" /> <T k="आवाज़ · Sound" />
        </p>
        <p className="mb-3 mt-1 text-sm text-[var(--muted)]">
          <One hi="हर रील में संगीत होता है। आपने आवाज़ रिकॉर्ड की है तो वह भी सुनाई देगी।" en="Music is added to every reel. If you recorded your voice, it plays too." />
        </p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Video sound">
          {SOUND.map((a) => {
            const on = (audio === "voice") === (a.id === "voice");
            return (
              <button
                key={a.id}
                onClick={() => setAudio(a.id)}
                aria-pressed={on}
                className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[18px] border px-2 py-3 text-center text-sm font-semibold transition ${
                  on ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--line-strong)]"
                }`}
              >
                <a.icon size={22} />
                {one(a.hi, a.en)}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-[var(--muted)]">
        <One hi="कम से कम 2 वीडियो। बाकी में फ़ोटो चलेगी।" en="At least 2 videos. A photo can fill the rest." /> <b className="text-[var(--ink)]">{videoCount}/2</b>
      </p>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <button className="kh-btn kh-btn-primary kh-btn-lg mt-3 w-full" disabled={!ready || busy || !templates.available} onClick={render}>
        {busy ? <Loader2 className="kh-spin" /> : <Clapperboard />} {busy && prepared < 100 ? (
          <><One hi="वीडियो तैयार हो रहा है" en="Getting the video ready" /> {prepared}%</>
        ) : (
          <T k="रील बनाओ · Make the reel" />
        )}
      </button>
    </Shell>
    {guide !== null && (
      <FilmGuide
        shots={shots}
        start={guide}
        filmed={Object.keys(clips)}
        videos={videos}
        sound={audio !== "voice"}
        onKeep={(s, { file, recorded }) => addClip(s.key, s.seconds, file, recorded)}
        onClose={() => setGuide(null)}
        onMake={() => {
          setGuide(null);
          render();
        }}
      />
    )}
    </>
  );
}

/** Her finished reel. Announced first when she waited for it, then it plays:
 *  the voice and the music would talk over each other. */
function ReelVideo({ src, poster, announce }: { src: string; poster?: string; announce: boolean }) {
  const one = useOne();
  const lang = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const { read } = useReadAloud(useCantRead());
  const line = useRef(one(SAY.ready.hi, SAY.ready.en));
  useEffect(() => {
    const play = () => video.current?.play().catch(() => {});
    const t = setTimeout(() => (announce ? read(line.current, lang).then(play) : play()), 0);
    return () => clearTimeout(t);
  }, [announce, lang, read]);
  return <video ref={video} src={src} poster={poster} controls playsInline loop className="aspect-[9/16] w-full" />;
}

/** The shot as it should look in the phone: a small upright frame, for someone
 *  who would rather look than read. */
const PICTURE: Record<string, React.ElementType> = {
  hands: Hand,
  detail: ScanSearch,
  material: Scissors,
  piece: Rotate3d,
  maker: UserRound,
  process: Hammer,
};
function FrameHint({ kind, n }: { kind: string; n: number }) {
  const Icon = PICTURE[kind] ?? Video;
  return (
    <div aria-hidden className="relative grid h-[92px] w-[56px] shrink-0 place-items-center rounded-[12px] border-[3px] border-[var(--ink)] bg-[var(--clay-soft)] text-[var(--clay)]">
      <Icon size={kind === "detail" ? 40 : 30} strokeWidth={1.8} />
      <span className="absolute -left-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-[var(--clay)] text-sm font-bold text-white">{n}</span>
    </div>
  );
}

function ClipPreview({ clip: { file, part, done }, onRemove }: { clip: Clip; onRemove: () => void }) {
  // The link lives exactly as long as the element that shows it.
  const show = useCallback(
    (el: HTMLVideoElement | HTMLImageElement | null) => {
      if (!el) return;
      const url = URL.createObjectURL(file);
      // Phones show a black box until told which frame to show.
      el.src = file.type.startsWith("video/") ? `${url}#t=0.1` : url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  const isVideo = file.type.startsWith("video/");
  return (
    <div className="kh-pop relative flex items-center gap-3 border-t border-[var(--line)] bg-[var(--sage-soft)] p-2.5">
      {isVideo ? (
        <video ref={show} muted playsInline preload="auto" className="h-16 w-12 rounded-lg bg-black object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={show} alt="" className="h-16 w-12 rounded-lg object-cover" />
      )}
      <span className="flex-1 text-sm font-semibold text-[var(--sage)]">
        {done || !isVideo ? (
          <><Check size={14} className="inline" /> {isVideo ? <One hi="वीडियो तैयार है" en="Video ready" /> : <One hi="फ़ोटो लग गई" en="Photo added" />}</>
        ) : (
          <><Loader2 size={14} className="kh-spin inline" /> <One hi="वीडियो तैयार हो रहा है" en="Getting the video ready" /> {Math.floor(part * 100)}%</>
        )}
      </span>
      <button aria-label="Remove" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white" onClick={onRemove}>
        <X size={18} />
      </button>
    </div>
  );
}
