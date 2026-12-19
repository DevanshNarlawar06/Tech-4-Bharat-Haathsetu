"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  PartyPopper,
  Pencil,
  Quote,
  Send,
  Share2,
  ShieldCheck,
  Store,
  Volume2,
  Wand2,
} from "lucide-react";

import { Compare, ErrorNote, Listen, One, PassportCover, Sheet, Shell, Skeleton, StepList, T, useCantRead, useToast, vars } from "@/components/katha/ui";
import { useReadAloud } from "@/lib/katha/speech";
import { PriceAdviceCard, usePriceAdvice } from "@/components/katha/price-advice";
import { StudioPhoto } from "@/components/katha/studio-photo";
import { useLang } from "@/i18n/client";
import { BRAND } from "@/lib/brand";
import { api, downloadUrl, type Channel, type Job, type Kit, passportQrUrl, type Post, type Profile, rupees } from "@/lib/katha/api";

const CHANNELS: { id: Channel; hi: string; en: string; icon: typeof Store; note: string }[] = [
  { id: "page", hi: "मेरा पेज", en: "My page and the Bazaar shop", icon: Store, note: "Goes live right away in both" },
  { id: "whatsapp_status", hi: "व्हाट्सऐप स्टेटस", en: "WhatsApp Status", icon: MessageCircle, note: "You tap Share on your phone" },
  { id: "whatsapp_chat", hi: "पुराने ग्राहक", en: "Past buyers on WhatsApp", icon: Send, note: "Sent from your own number" },
  { id: "instagram", hi: "इंस्टाग्राम", en: "Instagram", icon: Camera, note: "Caption is copied for you" },
  { id: "facebook", hi: "फ़ेसबुक", en: "Facebook", icon: Globe, note: "You tap Share" },
];

export default function KitPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const hindi = useLang() === "hi";
  const [kit, setKit] = useState<Kit | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "share" | "price" | "revise" | "words">(null);
  // Arriving straight from the new-piece flow: say it is done, as the app does.
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (new URLSearchParams(window.location.search).get("new") === "1") {
        setFresh(true);
        window.history.replaceState(null, "", window.location.pathname + window.location.hash);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const k = await api.kit(id);
      setKit(k);
      if (k.status === "processing" && k.job_id) setJob(await api.job(k.job_id));
      setPosts(await api.posts(id));
      api.profile().then(setMe).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // Home links here with #share when a post waits for her yes.
  useEffect(() => {
    if (kit?.status === "ready" && window.location.hash === "#share") {
      document.getElementById("share")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [kit?.status]);

  useEffect(() => {
    if (!job || job.status === "failed") return;
    if (job.status === "done") {
      if (kit?.status !== "processing") return;
      const t = setTimeout(load, 300);
      return () => clearTimeout(t);
    }
    // A failed poll sets a fresh copy, so the next one still runs: one dropped
    // request on a weak signal used to freeze this screen for good.
    const t = setTimeout(() => api.job(job.id).then(setJob).catch(() => setJob({ ...job })), 1100);
    return () => clearTimeout(t);
  }, [job, kit?.status, load]);

  const closeSheet = useCallback(() => setSheet(null), []);

  if (error)
    return (
      <Shell back="/studio" title={<One hi="आपकी चीज़" en="Your piece" />}>
        <ErrorNote message={error} onRetry={load} />
      </Shell>
    );
  if (!kit)
    return (
      <Shell back="/studio">
        <Skeleton className="mb-4 mt-2 aspect-square w-full" />
        <Skeleton className="mb-3 h-10 w-2/3" />
        <Skeleton className="h-40" />
      </Shell>
    );

  if (kit.status === "processing")
    return (
      <Shell glow back="/studio" title={<One hi="बन रहा है…" en="Making it…" />} subtitle="This takes about a minute">
        <div className="pt-4">{job ? <StepList steps={job.steps} /> : <Skeleton className="h-60" />}</div>
        {job?.status === "failed" && (
          <div className="mt-4">
            <ErrorNote message={job.error || "This piece could not be finished."} />
          </div>
        )}
      </Shell>
    );

  const p = kit.product;
  const title = hindi ? p?.title_hi || p?.title_en || "आपकी चीज़" : p?.title_en || p?.title_hi || "Your piece";
  const live = posts.filter((x) => x.state !== "rejected");
  const pagePublished = live.some((x) => x.channel === "page" && x.state === "published");
  const img = kit.post_image_url || kit.image_urls[0];
  const original = kit.image_urls[0];
  const studioShot = !!kit.post_image_url && !!original && kit.post_image_url !== original;
  const spoken = {
    hi: [title, p?.price_floor != null ? `दाम ${p.price} रुपये।` : "", live.length === 0 ? "सबको दिखाने के लिए नीचे का बटन दबाइए।" : ""]
      .filter(Boolean)
      .join(" "),
    en: [`${title}.`, p?.price_floor != null ? `The price is ${p.price} rupees.` : "", live.length === 0 ? "Tap the button below to share it." : ""]
      .filter(Boolean)
      .join(" "),
  };

  async function sharePassport() {
    if (!p) return;
    const url = `${window.location.origin}/p/${p.id}`;
    const text = `${p.title_en || title} · Handmade by ${me?.name && me.name !== "New artisan" ? me.name : "the maker"} · HaatSetu Craft Passport`;
    try {
      if (navigator.share) await navigator.share({ title: "Craft Passport", text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        toast("लिंक कॉपी हुआ · Link copied");
      }
    } catch {
      /* she closed the share sheet */
    }
  }

  return (
    <Shell glow back="/studio" listen={spoken}>
      {fresh && kit.status === "ready" && (
        <div className="kh-pop mb-4 flex items-center gap-3 rounded-[22px] bg-[var(--sage-soft)] p-4 text-[var(--sage)]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--sage)] text-white">
            <PartyPopper size={20} />
          </span>
          <span className="leading-tight">
            <b className="block text-[1.1rem]"><T k="तैयार है! · It&apos;s ready" /></b>
            <span className="text-sm">
              {kit.has_passport ? "Story, fair price and Craft Passport are done. Now share it." : "Story and price are done. Now share it."}
            </span>
          </span>
        </div>
      )}
      {kit.status === "failed" && (
        <div className="mb-4">
          <ErrorNote message="This piece could not be finished. Go back and record it again." />
        </div>
      )}

      {/* Photo: drag to compare with her own shot when the studio made a new one */}
      {img && studioShot ? (
        <div className="kh-rise mt-1">
          <Compare before={original} after={kit.post_image_url!} alt={title}>
            {kit.has_passport && (
              <span className="kh-tag pointer-events-none absolute left-3 top-3 bg-white/90 text-[var(--sage)] backdrop-blur">
                <ShieldCheck size={14} /> Passport
              </span>
            )}
          </Compare>
          <p className="mt-2 text-center text-sm text-[var(--muted)]"><T k="खींचकर देखिए · Drag to see your photo and the studio photo" /></p>
        </div>
      ) : (
        img && (
          <div className="kh-rise relative mx-auto mt-1 aspect-square w-full overflow-hidden rounded-[30px] shadow-[var(--shadow-lg)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt={title} className="h-full w-full object-cover" />
            {kit.has_passport && (
              <span className="kh-tag absolute left-3 top-3 bg-white/90 text-[var(--sage)] backdrop-blur">
                <ShieldCheck size={14} /> Passport
              </span>
            )}
          </div>
        )
      )}
      <StudioPhoto kit={kit} onChange={setKit} onToast={toast} />
      {kit.image_urls.length > 1 && (
        <div className="mt-3 flex justify-center gap-2">
          {kit.image_urls.slice(0, 3).map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="" className="h-12 w-12 rounded-xl object-cover opacity-90" />
          ))}
        </div>
      )}

      {/* Title and price */}
      <section className="kh-rise mt-5" style={vars({ "--i": 1 })}>
        <h1 className="text-[2rem]">{title}</h1>
        {hindi && p?.title_en && p.title_hi && <p className="text-[var(--muted)]">{p.title_en}</p>}
        {p && (
          <button
            onClick={() => setSheet("price")}
            className="mt-4 flex w-full items-center justify-between rounded-[22px] bg-[var(--surface)] p-4 text-left shadow-[var(--shadow)]"
          >
            <span>
              <span className="num block text-[2.2rem] leading-none">{p.price_floor != null ? rupees(p.price) : "—"}</span>
              <span className="mt-1.5 flex items-center gap-1.5 text-sm text-[var(--sage)]">
                {p.price_floor != null ? (
                  <>
                    <ShieldCheck size={15} /> <T k="सही दाम · Fair price, never below" /> {rupees(p.price_floor)}
                  </>
                ) : (
                  <span className="text-[var(--clay)]">Add hours and cost to set a fair price</span>
                )}
              </span>
            </span>
            <span className="kh-chip">
              <Pencil size={14} /> <One hi="बदलें" en="Change" />
            </span>
          </button>
        )}
      </section>

      {/* Share: the one main action */}
      <section id="share" className="kh-rise mt-4 scroll-mt-24" style={vars({ "--i": 2 })}>
        {live.length === 0 ? (
          <button className="kh-btn kh-btn-primary kh-btn-lg w-full" onClick={() => setSheet("share")} disabled={kit.status !== "ready"}>
            <Send size={20} /> <T k="सबको दिखाइए · Share it" />
          </button>
        ) : (
          <div className="kh-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[1.2rem]"><T k="कहाँ डाला · Shared on" /></h2>
              {CHANNELS.some((c) => !live.find((x) => x.channel === c.id)) && (
                <button className="kh-chip" onClick={() => setSheet("share")}>
                  + <One hi="और जगह" en="More places" />
                </button>
              )}
            </div>
            <div className="space-y-2">
              {live.map((post) => (
                <PostRow
                  key={post.id}
                  post={post}
                  productId={kit.product?.id}
                  onChange={(u) => setPosts(posts.map((x) => (x.id === u.id ? u : x)))}
                  onToast={toast}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Passport */}
      {kit.has_passport && p && (
        <section className="kh-rise mt-8" style={vars({ "--i": 3 })}>
          <h2 className="mb-1 text-[1.35rem]"><One hi="असली होने का सबूत" en="Proof that it is real" /></h2>
          <p className="mb-4 text-[0.95rem] text-[var(--muted)]">
            Your Craft Passport. Print the QR on the tag: a buyer scans it and sees your name, your village and where the money goes.
          </p>
          <PassportCover
            id={p.id}
            title={p.title_en || title}
            maker={me?.name && me.name !== "New artisan" ? me.name : hindi ? "आप · You" : "You"}
            place={[...new Set([me?.village, me?.district])].filter(Boolean).join(", ") || undefined}
            hours={p.hours_of_work}
            craft={me?.craft || p.category || p.material}
            issued={kit.created_at}
          >
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={passportQrUrl(p.id)} alt="Passport QR code" className="h-[104px] w-[104px] rounded-2xl bg-white p-1.5" />
              <div className="flex flex-1 flex-col gap-2">
                <a href={`/p/${p.id}`} target="_blank" rel="noreferrer" className="kh-btn kh-btn-gold kh-btn-sm">
                  <ExternalLink size={15} /> {pagePublished ? <T k="देखें · View" /> : "Preview"}
                </a>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={sharePassport} className="kh-btn kh-btn-sm border border-[var(--gold)]/40 text-[var(--gold)]">
                    <Share2 size={15} /> <One hi="भेजें" en="Share" />
                  </button>
                  <a href={passportQrUrl(p.id)} download={`passport-${p.id.slice(0, 8)}.svg`} className="kh-btn kh-btn-sm border border-[var(--gold)]/40 text-[var(--gold)]">
                    <Download size={15} /> QR
                  </a>
                </div>
              </div>
            </div>
          </PassportCover>
        </section>
      )}

      {/* Story */}
      <Story kit={kit} onChange={setKit} />

      {/* Quieter things */}
      <section className="kh-card mt-4 divide-y divide-[var(--line)] overflow-hidden">
        <button onClick={() => setSheet("words")} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-[var(--sand)]">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--sand)]">
            <Quote size={19} />
          </span>
          <span className="flex-1 leading-tight">
            <span className="block font-semibold"><T k="आपने क्या कहा · What we heard" /></span>
            <span className="text-sm text-[var(--muted)]">Your words, the name and the story. Fix anything</span>
          </span>
          <ChevronRight size={18} className="text-[var(--muted)]" />
        </button>
        {kit.reel_url && (
          <div className="p-4">
            <video
              src={kit.reel_url}
              controls
              playsInline
              preload="metadata"
              className="mx-auto aspect-[9/16] w-[220px] rounded-[20px] bg-black"
            />
            <a href={downloadUrl(kit.reel_url)} download className="kh-btn kh-btn-primary mt-3 w-full">
              <Download size={18} /> <T k="रील डाउनलोड करें · Download reel" />
            </a>
          </div>
        )}
        <Link href={`/studio/kit/${kit.id}/reel`} className="flex items-center gap-3 p-4 transition hover:bg-[var(--sand)]">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--sand)]">
            <Clapperboard size={20} />
          </span>
          <span className="flex-1 leading-tight">
            <span className="block font-semibold"><T k={kit.reel_url ? "आपकी रील · Your reel" : "रील बनाइए · Make a reel"} /></span>
            <span className="text-sm text-[var(--muted)]">{kit.reel_url ? "Ready. Tap to see or make another" : "Optional · from short clips of your hands at work"}</span>
          </span>
          <ChevronRight size={18} className="text-[var(--muted)]" />
        </Link>
        <button onClick={() => setSheet("revise")} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-[var(--sand)]">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--sand)]">
            <Wand2 size={20} />
          </span>
          <span className="flex-1 leading-tight">
            <span className="block font-semibold"><T k="बदलाव चाहिए · Change something" /></span>
            <span className="text-sm text-[var(--muted)]">Say what to change; we remake the story</span>
          </span>
          <ChevronRight size={18} className="text-[var(--muted)]" />
        </button>
      </section>

      {p && (
        <Sheet open={sheet === "price"} onClose={closeSheet} title="सही दाम · Fair price">
          <Price key={`${p.price}-${p.price_floor}`} kit={kit} wage={me?.wage_per_hour} onChange={(k) => { setKit(k); closeSheet(); }} />
        </Sheet>
      )}
      <Sheet open={sheet === "share"} onClose={closeSheet} title="कहाँ दिखाएँ? · Where to share">
        <ShareChoices
          kit={kit}
          posts={posts}
          onDone={(created) => {
            setPosts([...created, ...posts]);
            closeSheet();
            toast("हो गया · Shared");
          }}
        />
      </Sheet>
      <Sheet open={sheet === "words"} onClose={closeSheet} title="आपने क्या कहा · What we heard">
        <Words
          kit={kit}
          onChange={(k) => {
            setKit(k);
            closeSheet();
            toast("रख लिया · Saved");
          }}
        />
      </Sheet>
      <Sheet open={sheet === "revise"} onClose={closeSheet} title="क्या बदलें? · What to change?">
        <Revise
          kit={kit}
          onJob={(j, k) => {
            setKit(k);
            setJob(j);
            closeSheet();
          }}
        />
      </Sheet>
    </Shell>
  );
}

/* ---------- Story and captions ---------- */

function Story({ kit, onChange }: { kit: Kit; onChange: (k: Kit) => void }) {
  const reader = useLang();
  const [picked, setLang] = useState<"hi" | "en" | null>(null);
  const lang = picked ?? (reader === "en" ? "en" : "hi");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { on: speaking, toggle: readAloud } = useReadAloud(useCantRead());
  // story_local is in the language she spoke, which may be English. It only
  // stands in for Hindi for a reader of some third language.
  const otherReader = reader !== "hi" && reader !== "en" && picked === null;
  const story =
    lang === "en" ? kit.story_en : otherReader ? kit.story_local || kit.story_hi : kit.story_hi || kit.story_local;
  const captions = CHANNELS.filter((c) => kit.captions[c.id]);

  // The story may be in the language she spoke; read it in that one.
  const storyLang = lang === "en" ? "en" : story && story === kit.story_hi ? "hi" : kit.language || "hi";

  async function save(channel: string) {
    setSaving(true);
    setError(null);
    try {
      onChange(await api.updateKit(kit.id, { captions: { [channel]: { text: draft } } }));
      setEditing(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!story && captions.length === 0) return null;

  return (
    <section className="kh-rise kh-card mt-8 p-5" style={vars({ "--i": 4 })}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[1.3rem]"><One hi="आपकी कहानी" en="Your story" /></h2>
        <div className="flex rounded-full bg-[var(--sand)] p-1 text-sm font-semibold" role="group" aria-label="Language">
          {(["hi", "en"] as const).map((l) => (
            <button
              key={l}
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={`rounded-full px-3 py-1 transition ${lang === l ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}
            >
              {l === "hi" ? <One hi="हिंदी" en="Hindi" /> : "English"}
            </button>
          ))}
        </div>
      </div>
      <p key={lang} className="kh-fade text-[1.08rem] leading-relaxed">
        {story || "—"}
      </p>
      {story && (
        <button className="kh-btn kh-btn-ghost kh-btn-sm mt-4" onClick={() => readAloud(story ?? "", storyLang)}>
          <Volume2 size={16} /> <T k={speaking ? "रोकें · Stop" : "सुनिए · Listen"} />
        </button>
      )}

      {captions.length > 0 && (
        <details className="group mt-5 border-t border-[var(--line)] pt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
            <span>
              <T k="हर जगह के लिए लिखा · Captions for every channel" />
            </span>
            <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-2">
            {captions.map((c) => (
              <div key={c.id} className="kh-well p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <c.icon size={15} /> {c.en}
                  </span>
                  {editing !== c.id && (
                    <button
                      aria-label={`Edit ${c.en} caption`}
                      className="grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--surface)]"
                      onClick={() => {
                        setEditing(c.id);
                        setDraft(kit.captions[c.id].text);
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
                {editing === c.id ? (
                  <div className="space-y-2">
                    <textarea className="kh-input min-h-24" value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <div className="flex gap-2">
                      <button className="kh-btn kh-btn-dark kh-btn-sm flex-1" disabled={saving || !draft.trim()} onClick={() => save(c.id)}>
                        {saving ? <Loader2 size={16} className="kh-spin" /> : <Check size={16} />} <T k="रखें · Save" />
                      </button>
                      <button className="kh-btn kh-btn-ghost kh-btn-sm" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[0.96rem]">
                    {kit.captions[c.id].text}{" "}
                    {kit.captions[c.id].hashtags?.length ? (
                      <span className="text-[var(--clay)]">{kit.captions[c.id].hashtags!.join(" ")}</span>
                    ) : null}
                  </p>
                )}
              </div>
            ))}
            {error && <ErrorNote message={error} />}
          </div>
        </details>
      )}
    </section>
  );
}

/* ---------- Fair price ---------- */

/* The floor is arithmetic on the API side (api/app/services/pricing/floor.py):
   materials + hours × wage, plus 12% for wear, wastage and packing. Show that working. */
const OVERHEAD = 0.12;
function floorWorking(p: NonNullable<Kit["product"]>, wage?: number) {
  const m = p.material_cost ?? 0;
  const h = p.hours_of_work ?? 0;
  const floor = p.price_floor ?? 0;
  let w = wage || 60;
  let labour = Math.round(h * w);
  let over = Math.round((m + labour) * OVERHEAD);
  if (m + labour + over !== floor && h > 0) {
    // Her wage changed after this piece was priced: work back from the stored floor.
    labour = Math.max(0, Math.round(floor / (1 + OVERHEAD) - m));
    over = floor - m - labour;
    w = Math.round(labour / h);
  }
  return { m, h, w, labour, over, floor };
}

/* Why she chose a price other than the AI's. Optional, and worth having: her
   reasons are what a price model would one day learn from. */
const PRICE_REASONS: [string, string, string][] = [
  ["better_work", "मेरा काम बेहतर है", "My work is better"],
  ["sell_fast", "जल्दी बेचना है", "I want to sell fast"],
  ["usual", "मेरा यही दाम है", "My usual price"],
  ["buyer_asked", "ग्राहक ने कहा", "A buyer asked"],
];

function Price({ kit, wage, onChange }: { kit: Kit; wage?: number; onChange: (k: Kit) => void }) {
  const p = kit.product!;
  const toast = useToast();
  const ai = usePriceAdvice(kit.id);
  const advice = ai.view?.advice;
  const [reason, setReason] = useState<string | null>(null);
  const [editInputs, setEditInputs] = useState(false);
  const [price, setPrice] = useState(p.price ?? p.price_p50 ?? p.price_floor ?? 0);
  const [hours, setHours] = useState(p.hours_of_work?.toString() ?? "");
  const [material, setMaterial] = useState(p.material_cost?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priced = p.price_floor != null;
  const floor = p.price_floor ?? 0;
  // The market range once the AI has looked; until then, our estimate from her costs.
  const range = { low: advice?.low ?? p.price_p10, mid: advice?.price ?? p.price_p50, high: advice?.high ?? p.price_p90 };
  const max = Math.max((range.high ?? floor * 2) * 1.4, floor + 100);
  const pct = (v: number) => `${Math.min(100, Math.max(0, ((v - floor) / (max - floor)) * 100))}%`;

  async function save(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      onChange(await api.updateKit(kit.id, body));
      toast("दाम रख लिया · Price saved");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!priced || editInputs)
    return (
      <div className="space-y-4">
        <p className="text-[var(--muted)]">Tell us the hours and material cost, and we work out a price that pays your wage.</p>
        <div className="flex items-center gap-3">
          <span className="kh-label mb-0 w-24 shrink-0"><T k="घंटे · Hours" /></span>
          <button
            type="button"
            aria-label="One hour less"
            className="kh-icon-btn"
            onClick={() => setHours(String(Math.max(0, (Number(hours) || 0) - 1)))}
          >
            −
          </button>
          <span className="num flex-1 text-center text-[1.8rem]">{hours || "0"}</span>
          <button type="button" aria-label="One hour more" className="kh-icon-btn" onClick={() => setHours(String((Number(hours) || 0) + 1))}>
            +
          </button>
        </div>
        <label className="block">
          <span className="kh-label"><T k="सामान की लागत ₹ · Material cost" /></span>
          <input className="kh-input" inputMode="numeric" value={material} onChange={(e) => setMaterial(e.target.value.replace(/\D/g, ""))} />
        </label>
        {error && <ErrorNote message={error} />}
        <button
          className="kh-btn kh-btn-primary kh-btn-lg w-full"
          disabled={!Number(hours) || material === "" || saving}
          onClick={() => save({ hours_of_work: Number(hours), material_cost: Number(material) })}
        >
          {saving && <Loader2 size={18} className="kh-spin" />} <T k="दाम निकालें · Work out the price" />
        </button>
        {editInputs && (
          <button className="kh-btn kh-btn-quiet w-full" onClick={() => setEditInputs(false)}>
            Cancel
          </button>
        )}
      </div>
    );

  const work = floorWorking(p, wage);

  return (
    <div>
      <div className="num text-center text-[3.4rem] leading-none">{rupees(price)}</div>
      <p className="mt-1 text-center text-sm text-[var(--muted)]">{p.hours_of_work} <T k="घंटे का काम · hours of work" /></p>

      <div className="relative mt-8 h-16">
        {range.low != null && range.high != null && (
          <span
            className="absolute top-[2px] h-7 rounded-full bg-[var(--haldi-soft)]"
            style={{ left: pct(range.low), width: `calc(${pct(range.high)} - ${pct(range.low)})` }}
            title={advice?.low != null ? "Where similar pieces sell" : "Our estimate from your costs"}
          />
        )}
        <input
          type="range"
          aria-label="Price"
          min={floor}
          max={Math.round(max)}
          step={10}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          className="kh-range absolute inset-x-0 top-0"
        />
        <span className="absolute left-0 top-10 text-xs font-semibold text-[var(--sage)]"><One hi="न्यूनतम" en="Lowest" /> {rupees(floor)}</span>
        {range.mid != null && (
          <span
            className="absolute top-10 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-[#7a4b05]"
            style={{ left: `clamp(9.5rem, ${pct(range.mid)}, calc(100% - 3.5rem))` }}
          >
            {advice?.price != null ? <One hi="AI का सुझाव" en="AI suggests" /> : <One hi="अंदाज़ा" en="Estimate" />} ~{rupees(range.mid)}
          </span>
        )}
      </div>

      {advice?.price != null && price !== advice.price && price !== p.price && (
        <div className="mt-4">
          <p className="text-sm text-[var(--muted)]"><One hi="यह दाम क्यों? बताना ज़रूरी नहीं।" en="Why this price? You can skip this." /></p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRICE_REASONS.map(([key, hi, en]) => (
              <button
                key={key}
                type="button"
                aria-pressed={reason === key}
                className={`kh-chip min-h-[44px] ${reason === key ? "ring-2 ring-[var(--clay)]" : ""}`}
                onClick={() => setReason(reason === key ? null : key)}
              >
                <One hi={hi} en={en} />
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        className="kh-btn kh-btn-primary kh-btn-lg mb-4 mt-4 w-full"
        disabled={saving || price === p.price}
        onClick={() => save({ price, ...(reason && price !== advice?.price ? { price_reason: reason } : {}) })}
      >
        {saving ? <Loader2 size={18} className="kh-spin" /> : <Check size={18} />} <T k="यह दाम रखें · Keep this price" />
      </button>

      <PriceAdviceCard state={ai} price={p.price ?? 0} saving={saving} onUse={(v) => save({ price: v, price_reason: "ai" })} />

      <div className="mt-3 flex gap-3 rounded-[20px] bg-[var(--sage-soft)] p-4 text-[0.95rem] text-[var(--sage)]">
        <ShieldCheck size={20} className="shrink-0" />
        <p>
          <b><One hi="आपकी मज़दूरी पक्की।" en="Your wage is safe." /></b> The price cannot go below {rupees(floor)}: your hours at a fair wage, plus materials and a
          little for wear and tear.
        </p>
      </div>

      <details className="group mt-3 rounded-[20px] border border-[var(--line)] p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
          <span>
            <T k={`हिसाब देखें · How we got ${rupees(floor)}`} />
          </span>
          <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <dl className="mt-3 space-y-2 text-[0.98rem]">
          <div className="flex justify-between gap-3">
            <dt><T k="सामान · Materials" /></dt>
            <dd className="num">{rupees(work.m)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>
              <T k="मज़दूरी · Your wage" />{" "}
              <span className="text-sm text-[var(--muted)]">
                ({work.h} h × {rupees(work.w)})
              </span>
            </dt>
            <dd className="num">{rupees(work.labour)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>
              <T k="घिसाई, पैकिंग · Wear, packing" /> <span className="text-sm text-[var(--muted)]">(12%)</span>
            </dt>
            <dd className="num">{rupees(work.over)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-[var(--line)] pt-2 font-semibold text-[var(--sage)]">
            <dt><T k="न्यूनतम दाम · Lowest price" /></dt>
            <dd className="num">{rupees(floor)}</dd>
          </div>
        </dl>
        <button className="kh-btn kh-btn-ghost kh-btn-sm mt-3 w-full" onClick={() => setEditInputs(true)}>
          <Pencil size={14} /> <T k="घंटे या लागत बदलें · Change hours or cost" />
        </button>
      </details>
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
    </div>
  );
}

/* ---------- Share: her yes, then each channel ---------- */

function ShareChoices({ kit, posts, onDone }: { kit: Kit; posts: Post[]; onDone: (p: Post[]) => void }) {
  const taken = useMemo(() => new Set(posts.filter((p) => p.state !== "rejected").map((p) => p.channel)), [posts]);
  const open = CHANNELS.filter((c) => !taken.has(c.id));
  const [picked, setPicked] = useState<Set<Channel>>(
    () => new Set((["page", "whatsapp_status"] as Channel[]).filter((c) => !taken.has(c))),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = [...picked].filter((c) => !taken.has(c));

  async function post() {
    setBusy(true);
    setError(null);
    try {
      onDone(await api.createPosts(kit.id, choices, true));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="space-y-2">
        {open.map((c) => {
          const on = picked.has(c.id);
          return (
            <button
              key={c.id}
              onClick={() => {
                const n = new Set(picked);
                if (on) n.delete(c.id);
                else n.add(c.id);
                setPicked(n);
              }}
              aria-pressed={on}
              className={`flex w-full items-center gap-3 rounded-[20px] border p-3.5 text-left transition ${
                on ? "border-[var(--ink)] bg-[var(--surface)] shadow-[var(--shadow)]" : "border-[var(--line-strong)]"
              }`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sand)]">
                <c.icon size={19} />
              </span>
              <span className="flex-1 leading-tight">
                <span className="block font-semibold"><One hi={c.hi} en={c.en} /></span>
                <span className="block text-sm text-[var(--muted)]">{c.note}</span>
              </span>
              <span
                className={`grid h-7 w-7 place-items-center rounded-full border-2 transition ${
                  on ? "border-[var(--clay)] bg-[var(--clay)] text-white" : "border-[var(--line-strong)]"
                }`}
              >
                {on && <Check size={15} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-sm text-[var(--muted)]">
        {rupees(kit.product?.price)} · <T k="आपकी हाँ के बिना कुछ नहीं जाता · Nothing goes out without your yes" />
      </p>
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      <button className="kh-btn kh-btn-primary kh-btn-lg mt-3 w-full" disabled={busy || choices.length === 0} onClick={post}>
        {busy ? <Loader2 className="kh-spin" /> : <Check />} <T k="हाँ, डाल दो · Yes, share" /> {choices.length ? `(${choices.length})` : ""}
      </button>
    </div>
  );
}

function PostRow({ post, productId, onChange, onToast }: { post: Post; productId?: string; onChange: (p: Post) => void; onToast: (m: string) => void }) {
  const channel = CHANNELS.find((c) => c.id === post.channel) ?? CHANNELS[0];
  const sp = post.share_payload ?? {};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tag =
    post.state === "published"
      ? ["हो गया · Live", "kh-tag-ok"]
      : post.state === "publishing"
        ? ["भेजना बाकी · To send", "kh-tag-wait"]
        : post.state === "awaiting_approval"
          ? ["आपकी हाँ चाहिए · Needs your yes", "kh-tag-clay"]
          : post.state === "failed"
            ? ["रुका · Failed", "kh-tag-bad"]
            : [post.state, "bg-[var(--sand)]"];

  async function act(fn: () => Promise<Post>, msg?: string) {
    setBusy(true);
    setError(null);
    try {
      onChange(await fn());
      if (msg) onToast(msg);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(sp.text ?? post.caption ?? "");
      onToast("कॉपी हो गया · Caption copied");
    } catch {
      setError("Could not copy. Long-press the caption to copy it.");
    }
  }

  return (
    <div className="kh-well p-3">
      <div className="flex items-center gap-3">
        <channel.icon size={19} className="shrink-0" />
        <span className="flex-1 font-semibold"><One hi={channel.hi} en={channel.en} /></span>
        <span className={`kh-tag ${tag[1]}`}><T k={tag[0]} /></span>
      </div>
      {post.state === "awaiting_approval" && (
        <button className="kh-btn kh-btn-primary kh-btn-sm mt-3 w-full" disabled={busy} onClick={() => act(() => api.approvePost(post.id))}>
          {busy ? <Loader2 size={16} className="kh-spin" /> : <Check size={16} />} <T k="हाँ · Approve" />
        </button>
      )}
      {post.state === "publishing" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {sp.intent_url ? (
            <a
              href={sp.intent_url}
              target="_blank"
              rel="noreferrer"
              className="kh-btn kh-btn-dark kh-btn-sm"
              onClick={() => sp.copy_caption_first && copy()}
            >
              <ExternalLink size={15} /> <T k="खोलें · Open" />
            </a>
          ) : (
            <button className="kh-btn kh-btn-dark kh-btn-sm" onClick={copy}>
              <Copy size={15} /> Copy caption
            </button>
          )}
          {sp.media_urls?.[0] ? (
            <a href={downloadUrl(sp.media_urls[0])} download className="kh-btn kh-btn-ghost kh-btn-sm" target="_blank" rel="noreferrer">
              <Download size={15} /> {sp.media_urls[0].endsWith(".mp4") ? "Reel" : "Photo"}
            </a>
          ) : (
            <button className="kh-btn kh-btn-ghost kh-btn-sm" onClick={copy}>
              <Copy size={15} /> Copy
            </button>
          )}
          <button
            className="kh-btn kh-btn-primary kh-btn-sm col-span-2"
            disabled={busy}
            onClick={() => act(() => api.confirmShared(post.id), "बढ़िया! · Marked as shared")}
          >
            <Check size={15} /> <T k="भेज दिया · I sent it" />
          </button>
        </div>
      )}
      {post.state === "published" && post.channel === "page" && (sp.url || post.link) && (
        <a href={sp.url ?? post.link} target="_blank" rel="noreferrer" className="mt-1.5 block truncate pl-8 text-sm text-[var(--clay)] underline">
          {(sp.url ?? post.link).replace(/^https?:\/\//, "")}
        </a>
      )}
      {post.state === "published" && post.channel === "page" && productId && (
        <a href={`${BRAND.bazaar}/item/${productId}`} target="_blank" rel="noreferrer" className="block py-1.5 pl-8 text-sm text-[var(--clay)] underline">
          <T k="बाज़ार में देखो · See it in the Bazaar" />
        </a>
      )}
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} />
        </div>
      )}
    </div>
  );
}

/* ---------- Change it ---------- */

function Revise({ kit, onJob }: { kit: Kit; onJob: (j: Job, k: Kit) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quick = [
    ["छोटा करो", "Make it shorter"],
    ["और प्यारा लिखो", "Make it warmer"],
    ["दाम मत लिखो", "Leave out the price"],
  ];

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.reviseKit(kit.id, text);
      if (res.job) onJob(res.job, res.kit);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {quick.map(([hi, en]) => (
          <button key={en} className="kh-chip" aria-pressed={text === en} onClick={() => setText(en)}>
            <One hi={hi} en={en} />
          </button>
        ))}
      </div>
      <textarea className="kh-input min-h-28" placeholder="Or say it in your words…" value={text} onChange={(e) => setText(e.target.value)} />
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} />
        </div>
      )}
      <button className="kh-btn kh-btn-primary kh-btn-lg mt-3 w-full" disabled={!text.trim() || busy} onClick={go}>
        {busy ? <Loader2 className="kh-spin" /> : <Wand2 />} <T k="फिर से बनाओ · Remake" />
      </button>
    </div>
  );
}

/* ---------- What we heard: her words, and the name and story we wrote from them ---------- */

function Words({ kit, onChange }: { kit: Kit; onChange: (k: Kit) => void }) {
  const reader = useLang();
  const p = kit.product;
  const [titleHi, setTitleHi] = useState(p?.title_hi ?? "");
  const [titleEn, setTitleEn] = useState(p?.title_en ?? "");
  const [lang, setLang] = useState<"hi" | "en">(reader === "en" ? "en" : "hi");
  const hindiKey = kit.story_local && reader !== "hi" && reader !== "en" ? "story_local" : "story_hi";
  const storyKey = lang === "hi" ? hindiKey : "story_en";
  const [stories, setStories] = useState({ hi: kit[hindiKey] || "", en: kit.story_en || "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const facts = [p?.category, p?.material, p?.technique].filter((x): x is string => !!x);

  async function save() {
    setSaving(true);
    setError(null);
    const body: Record<string, unknown> = {};
    if (titleHi !== (p?.title_hi ?? "")) body.title_hi = titleHi;
    if (titleEn !== (p?.title_en ?? "")) body.title_en = titleEn;
    if (stories.hi !== (kit[hindiKey] || "")) body[hindiKey] = stories.hi;
    if (stories.en !== (kit.story_en || "")) body.story_en = stories.en;
    try {
      onChange(Object.keys(body).length ? await api.updateKit(kit.id, body) : kit);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {kit.transcript && (
        <figure className="kh-well p-4">
          <figcaption className="mb-1 flex items-center justify-between text-sm text-[var(--muted)]">
            <span><T k="हमने सुना · We heard" />{kit.language ? ` · ${kit.language.toUpperCase()}` : ""}</span>
            <Listen text={kit.transcript} lang={kit.language || "hi"} />
          </figcaption>
          <blockquote className="text-[1.05rem] italic leading-relaxed">“{kit.transcript}”</blockquote>
          {kit.audio_url && (
            <audio controls preload="none" src={kit.audio_url} className="mt-3 w-full">
              Your recording
            </audio>
          )}
        </figure>
      )}
      {facts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {facts.map((f) => (
            <span key={f} className="kh-tag bg-[var(--sand)] capitalize">
              {f.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      )}
      {p && (
        <>
          <label className="block">
            <span className="kh-label"><T k="नाम (हिंदी) · Name (Hindi)" /></span>
            <input className="kh-input" value={titleHi} maxLength={160} onChange={(e) => setTitleHi(e.target.value)} />
          </label>
          <label className="block">
            <span className="kh-label">Name (English)</span>
            <input className="kh-input" value={titleEn} maxLength={160} onChange={(e) => setTitleEn(e.target.value)} />
          </label>
        </>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="kh-label mb-0"><T k="कहानी · Story" /></span>
          <div className="flex rounded-full bg-[var(--sand)] p-1 text-sm font-semibold" role="group" aria-label="Story language">
            {(["hi", "en"] as const).map((l) => (
              <button
                key={l}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
                className={`rounded-full px-3 py-1 transition ${lang === l ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}
              >
                {l === "hi" ? <One hi="हिंदी" en="Hindi" /> : "English"}
              </button>
            ))}
          </div>
        </div>
        <textarea
          key={storyKey}
          className="kh-input min-h-32"
          value={stories[lang]}
          onChange={(e) => setStories({ ...stories, [lang]: e.target.value })}
        />
      </div>
      {error && <ErrorNote message={error} />}
      <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={saving || (!!p && !titleHi.trim() && !titleEn.trim())} onClick={save}>
        {saving ? <Loader2 size={18} className="kh-spin" /> : <Check size={18} />} <T k="रखें · Save" />
      </button>
    </div>
  );
}
