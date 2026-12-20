"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Clapperboard, Download, Film, Image as ImageIcon, Info, Loader2, Music, Video, Volume2, VolumeX, X } from "lucide-react";

import { ErrorNote, One, Shell, Skeleton, StepList, T, useToast, vars } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import { api, downloadUrl, type Reel } from "@/lib/katha/api";
import { shrinkVideo } from "@/lib/katha/shrink";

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

export default function ReelStudio() {
  const hindi = useLang() === "hi";
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [templates, setTemplates] = useState<Templates | null>(null);
  const [template, setTemplate] = useState("making_of");
  const [audio, setAudio] = useState("mix");
  const [reel, setReel] = useState<Reel | null>(null);
  const [clips, setClips] = useState<Record<string, File>>({});
  const [busy, setBusy] = useState(false);
  // Which clip is being made small, counting from 1. 0: none.
  const [shrinking, setShrinking] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.reelTemplates(), api.reels(id).catch(() => [] as Reel[])])
      .then(async ([t, rs]) => {
        // Drafts pile up each time a story is picked, so the newest row is not
        // the reel: a finished or running one comes before any draft.
        const made = rs.find((r) => r.status !== "planned");
        const latest = made && (made.status !== "failed" || made.can_retry) ? made : rs.find((r) => r.status === "planned");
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
    const t = setTimeout(() => api.reel(reel.id).then(setReel).catch(() => setReel({ ...reel })), 1300);
    return () => clearTimeout(t);
  }, [reel]);

  const shots = useMemo(
    () => reel?.plan.shots ?? templates?.templates[template]?.shots.map((s) => ({ ...s, caption: "" })) ?? [],
    [reel, templates, template],
  );
  const videoCount = Object.values(clips).filter((f) => f.type.startsWith("video/")).length;
  const ready = videoCount >= 2;

  async function plan(t: string) {
    setTemplate(t);
    setClips({});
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
    const originals = chosen.map((s) => clips[s.key]);
    try {
      const fd = new FormData();
      for (const [i, s] of chosen.entries()) {
        setShrinking(i + 1);
        const small = await shrinkVideo(originals[i]);
        fd.append("clips", small, small.name);
        fd.append("shot_keys", s.key);
      }
      setShrinking(0);
      fd.append("audio_mode", audio);
      // Keeping the clips as filmed is extra: it never holds up or fails a reel.
      const targets = await api.reelOriginals(reel.id, originals).catch(() => []);
      setReel(await api.renderReel(reel.id, fd));
      targets.forEach((t, i) => {
        if (t.url) fetch(t.url, { method: "PUT", body: originals[i], headers: { "content-type": originals[i].type } }).catch(() => {});
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setShrinking(0);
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
      <Shell back={`/studio/kit/${id}`} title="रील तैयार! · Reel ready" subtitle={`${reel.seconds?.toFixed(0) ?? ""} seconds · 9:16`}>
        <div className="kh-pop mx-auto mt-2 w-[260px] overflow-hidden rounded-[28px] border-[6px] border-[var(--ink)] bg-black shadow-[var(--shadow-lg)]">
          <video src={reel.video_url} poster={reel.poster_url} controls autoPlay playsInline loop className="aspect-[9/16] w-full" />
        </div>
        <div className="mt-5 space-y-2">
          <a href={downloadUrl(reel.video_url)} download className="kh-btn kh-btn-primary kh-btn-lg w-full">
            <Download size={20} /> <T k="फ़ोन में रखें · Save to phone" />
          </a>
          <Link href={`/studio/kit/${id}#share`} className="kh-btn kh-btn-dark w-full" onClick={() => toast("Reel added to your posts")}>
            <Check size={18} /> <T k="पोस्ट में लगाएँ · Use in my posts" />
          </Link>
          <button className="kh-btn kh-btn-ghost w-full" onClick={() => { setReel(null); setClips({}); plan(template); }}>
            <Clapperboard size={18} /> <T k="दूसरी रील · Make another" />
          </button>
        </div>
      </Shell>
    );

  /* ---------- Rendering ---------- */
  if (reel?.status === "rendering")
    return (
      <Shell back={`/studio/kit/${id}`} title={<One hi="रील बन रही है…" en="Making your reel…" />} subtitle="A few minutes. You can come back later.">
        <div className="kh-rise relative mx-auto my-4 grid h-40 w-24 place-items-center overflow-hidden rounded-2xl bg-[var(--kattha)]">
          <Film size={40} className="text-[var(--gold)]" />
          <span className="kh-shimmer absolute inset-0 opacity-20" />
        </div>
        {reel.job ? <StepList steps={reel.job.steps} /> : <Skeleton className="h-48" />}
      </Shell>
    );

  /* ---------- Plan and film ---------- */
  return (
    <Shell back={`/studio/kit/${id}`} title="रील बनाइए · Make a reel" subtitle="Optional · your photo listing is already done">
      {!templates.available && (
        <div className="kh-rise mb-4 flex gap-3 rounded-[20px] bg-[var(--haldi-soft)] p-4 text-[0.95rem] text-[#7a4b05]">
          <Info size={20} className="shrink-0" />
          Reel making is switched off on this server right now. You can still plan the shots.
        </div>
      )}
      {reel?.status === "failed" && (
        <div className="mb-4">
          <ErrorNote message={reel.error || "The reel could not be made. Try other clips."} />
          {reel.can_retry && (
            <>
              <button className="kh-btn kh-btn-dark kh-btn-lg mt-3 w-full" disabled={busy} onClick={retry}>
                {busy ? <Loader2 className="kh-spin" /> : <Clapperboard />} <T k="फिर से कोशिश करें · Try again" />
              </button>
              <p className="mt-2 text-center text-sm text-[var(--muted)]">
                <T k="आपके वीडियो सेव हैं · Your videos are saved. This try is a little lighter in quality." />
              </p>
            </>
          )}
        </div>
      )}

      <p className="mb-2 mt-1 font-semibold"><T k="कैसी रील? · Choose a story" /></p>
      <div className="mb-5 grid grid-cols-3 gap-2">
        {Object.entries(templates.templates).map(([key, t], i) => (
          <button
            key={key}
            onClick={() => plan(key)}
            aria-pressed={template === key}
            className={`kh-pop rounded-[20px] border p-3 text-left transition ${
              template === key ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--line-strong)] bg-[var(--surface)]"
            }`}
            style={vars({ "--i": i })}
          >
            <span className="display block text-[1.05rem] leading-tight">{hindi ? t.title_hi : t.title_en}</span>
            {hindi && <span className="block text-xs opacity-75">{t.title_en}</span>}
            <span className="mt-1 block text-xs opacity-75">{t.shots.length} shots</span>
          </button>
        ))}
      </div>

      <div className="mb-5 rounded-[24px] border-2 border-[var(--ink)] bg-[var(--surface)] p-4">
        <p className="flex items-center gap-2 text-[1.15rem] font-semibold">
          <Music size={22} className="text-[var(--clay)]" /> <T k="आवाज़ · Sound" />
        </p>
        <p className="mb-3 mt-1 text-sm text-[var(--muted)]">
          <T k="हर रील में संगीत होता है · Music is added to every reel. If you recorded a voice note, it plays on top with captions." />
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
                {hindi ? a.hi : a.en}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mb-1 font-semibold"><T k="ये शॉट लीजिए · Film these shots" /></p>
      <p className="mb-2 text-sm text-[var(--muted)]">
        <T k="फ़ोन सीधा रखें, 1080p पर · Hold the phone upright and set the camera to 1080p, 30 fps. 4K takes much longer." />
      </p>
      <ol className="space-y-3">
        {shots.map((s, i) => {
          const f = clips[s.key];
          return (
            <li key={`${template}-${s.key}`} className="kh-rise kh-card overflow-hidden" style={vars({ "--i": i })}>
              <div className="flex gap-3 p-3">
                <span className="display grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--clay-soft)] text-lg text-[var(--clay)]">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-tight">{hindi ? s.prompt_hi : s.prompt_en}</p>
                  <p className="text-sm text-[var(--muted)]">{hindi ? `${s.prompt_en} · ` : ""}~{Math.round(s.seconds)}s</p>
                </div>
              </div>
              {f ? (
                <ClipPreview file={f} onRemove={() => setClips((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== s.key)))} />
              ) : (
                <div className="grid grid-cols-2 border-t border-[var(--line)]">
                  <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 font-semibold text-[var(--clay)] hover:bg-[var(--sand)]">
                    <Video size={18} /> <One hi="वीडियो बनाएँ" en="Record video" />
                    <input
                      type="file"
                      accept="video/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) setClips((all) => ({ ...all, [s.key]: f }));
                      }}
                    />
                  </label>
                  <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 border-l border-[var(--line)] text-sm text-[var(--muted)] hover:bg-[var(--sand)]">
                    <ImageIcon size={16} /> <One hi="गैलरी से" en="From gallery" />
                    <input
                      type="file"
                      accept="video/*,image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) setClips((all) => ({ ...all, [s.key]: f }));
                      }}
                    />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-center text-sm text-[var(--muted)]">
        <T k="कम से कम 2 वीडियो · At least 2 videos; a photo can fill the other shots." /> <b className="text-[var(--ink)]">{videoCount}/2</b>
      </p>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <button className="kh-btn kh-btn-primary kh-btn-lg mt-3 w-full" disabled={!ready || busy || !templates.available} onClick={render}>
        {busy ? <Loader2 className="kh-spin" /> : <Clapperboard />} {shrinking ? (
          <One hi={`वीडियो तैयार हो रहा है ${shrinking}/${Object.keys(clips).length}`} en={`Preparing video ${shrinking}/${Object.keys(clips).length}`} />
        ) : (
          <T k="रील बनाओ · Make the reel" />
        )}
      </button>
    </Shell>
  );
}

function ClipPreview({ file, onRemove }: { file: File; onRemove: () => void }) {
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
        <Check size={14} className="inline" /> {isVideo ? "Clip added" : "Photo added (slow zoom)"}
      </span>
      <button aria-label="Remove" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white" onClick={onRemove}>
        <X size={18} />
      </button>
    </div>
  );
}
