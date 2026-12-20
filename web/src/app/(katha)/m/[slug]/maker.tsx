"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Bell, Clock, Hand, Loader2, MapPin, MessageCircle, Play, ShieldCheck, Sparkles, X } from "lucide-react";

import { Empty, ErrorNote, Mark, Sheet, Skeleton, ToastHost, useToast, vars } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import { BRAND } from "@/lib/brand";
import { api, type PublicMaker, type PublicProduct, rupees } from "@/lib/katha/api";

export default function MakerPage(props: { slug: string; item?: string; channel?: string }) {
  return (
    <ToastHost>
      <Maker {...props} />
    </ToastHost>
  );
}

function Maker({ slug, item, channel }: { slug: string; item?: string; channel?: string }) {
  const [maker, setMaker] = useState<PublicMaker | null>(null);
  const inHindi = useLang() === "hi";
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<PublicProduct | null>(null);
  const [ask, setAsk] = useState<PublicProduct | null | undefined>(undefined);
  const [follow, setFollow] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return; // count one open per visit, even in dev double-render
    loaded.current = true;
    api
      .maker(slug, channel)
      .then((m) => {
        setMaker(m);
        if (item) setOpen(m.products.find((p) => p.id === item) ?? null);
      })
      .catch((e) => setError(e.message));
  }, [slug, channel, item]);

  if (error)
    return (
      <div className="kh-page grid min-h-dvh place-items-center p-6">
        <div className="flex max-w-sm flex-col items-center text-center">
          <Mark size={56} />
          <h1 className="mt-5 text-[1.9rem]">This page is not here</h1>
          <p className="mb-4 mt-1 text-[var(--muted)]">The link may be wrong, or the maker has moved their page.</p>
          <ErrorNote message={error} />
          <Link href="/" className="kh-btn kh-btn-ghost mt-5">
            {BRAND.name} home
          </Link>
        </div>
      </div>
    );

  if (!maker)
    return (
      <div className="kh-page min-h-dvh">
        <div className="mx-auto max-w-5xl space-y-6 p-6">
          <Skeleton className="mx-auto h-24 w-24 rounded-full" />
          <Skeleton className="mx-auto h-10 w-64" />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Skeleton className="aspect-[4/5]" />
            <Skeleton className="aspect-[4/5]" />
            <Skeleton className="aspect-[4/5]" />
          </div>
        </div>
      </div>
    );

  const story = (inHindi ? maker.story_hi || maker.story_en : maker.story_en || maker.story_hi) || maker.story_local;
  const place = [...new Set([maker.village, maker.district, maker.state_code])].filter(Boolean).join(", ");
  const first = maker.name.split(" ")[0];

  return (
    <div className="kh-page relative min-h-dvh overflow-x-clip pb-20">
      <div aria-hidden className="kh-glow-wrap kh-grain pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden">
        <div className="kh-glow kh-breathe" style={{ height: 480 }} />
      </div>

      <div className="relative mx-auto max-w-5xl px-5">
        <header className="flex items-center justify-between py-5">
          <Link href="/" className="flex items-center gap-2" aria-label={`${BRAND.name} home`}>
            <Mark size={28} />
            <span className="display text-lg">{BRAND.name.toLowerCase()}</span>
          </Link>
          <button className="kh-btn kh-btn-ghost kh-btn-sm" onClick={() => setFollow(true)}>
            <Bell size={16} /> Follow{maker.followers ? ` · ${maker.followers}` : ""}
          </button>
        </header>

        {/* The maker */}
        <section className="flex flex-col items-center pt-8 text-center">
          {maker.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={maker.avatar_url} alt="" className="kh-pop h-32 w-32 rounded-full object-cover shadow-[var(--shadow-lg)]" />
          ) : (
            <span className="kh-pop display grid h-24 w-24 place-items-center rounded-full bg-[var(--ink)] text-[2.4rem] text-[var(--paper)] shadow-[var(--shadow-lg)]">
              {maker.name.slice(0, 1)}
            </span>
          )}
          <p className="kh-rise eyebrow mt-6" style={vars({ "--i": 1 })}>
            {maker.craft ?? "Handmade"}
            {maker.gi_craft && " · GI craft"}
          </p>
          <h1 className="kh-rise mt-2 text-[2.8rem] leading-[1.05] md:text-[3.6rem]" style={vars({ "--i": 2 })}>
            {maker.name}
            {maker.is_verified && <BadgeCheck className="ml-2 inline align-[-0.1em] text-[var(--sage)]" size={32} aria-label="Verified artisan" />}
          </h1>
          <div className="kh-rise mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[var(--muted)]" style={vars({ "--i": 3 })}>
            {place && (
              <span className="flex items-center gap-1.5">
                <MapPin size={17} /> {place}
              </span>
            )}
            {maker.years_experience ? (
              <span className="flex items-center gap-1.5">
                <Hand size={17} /> {maker.years_experience} years at the craft
              </span>
            ) : null}
          </div>
          {story && (
            <blockquote className="kh-rise display mt-8 max-w-2xl text-[1.35rem] font-normal leading-relaxed text-[var(--ink)]" style={vars({ "--i": 4 })}>
              “{story}”
            </blockquote>
          )}
          <button className="kh-rise kh-btn kh-btn-primary kh-btn-lg mt-8" onClick={() => setAsk(null)} style={vars({ "--i": 5 })}>
            <MessageCircle size={20} /> Ask {first}
          </button>
        </section>

        {/* Three promises */}
        <section className="kh-rise mt-14 grid gap-3 sm:grid-cols-3" style={vars({ "--i": 6 })}>
          {[
            { icon: Hand, t: "Made by hand", d: "Every piece here is made by the person on this page." },
            { icon: ShieldCheck, t: "A passport you can check", d: "Each piece carries a signed record of its origin." },
            { icon: Sparkles, t: "Fair to the maker", d: "Prices never go below a fair wage for the hours of work." },
          ].map((x) => (
            <div key={x.t} className="kh-card flex gap-3 p-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--clay-soft)] text-[var(--clay)]">
                <x.icon size={19} />
              </span>
              <div>
                <p className="font-semibold">{x.t}</p>
                <p className="text-sm text-[var(--muted)]">{x.d}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Pieces */}
        <main className="pt-14">
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="text-[2rem]">{first}’s work</h2>
            <span className="text-[var(--muted)]">
              {maker.products.length} {maker.products.length === 1 ? "piece" : "pieces"}
            </span>
          </div>
          {maker.products.length === 0 && (
            <div className="kh-card">
              <Empty icon={Hand} hi="New pieces are on the way" en={`Follow ${first} to hear when something new is ready.`} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {maker.products.map((p, i) => (
              <button key={p.id} onClick={() => setOpen(p)} className="kh-rise group text-left" style={vars({ "--i": i })}>
                <div className="relative aspect-[4/5] overflow-hidden rounded-[26px] bg-[var(--sand)] shadow-[var(--shadow)]">
                  {p.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt={p.title_en ?? ""} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  )}
                  {p.reel_url && (
                    <span className="kh-tag absolute right-2.5 top-2.5 bg-black/55 text-white">
                      <Play size={11} fill="currentColor" /> Reel
                    </span>
                  )}
                  {p.has_passport && (
                    <span className="kh-tag absolute bottom-2.5 left-2.5 bg-white/90 text-[var(--sage)] backdrop-blur">
                      <ShieldCheck size={12} /> Passport
                    </span>
                  )}
                </div>
                <div className="px-1 pt-3">
                  <p className="line-clamp-1 font-semibold">{p.title_en || p.title_hi}</p>
                  <div className="mt-0.5 flex items-center justify-between">
                    <span className="num text-[1.25rem]">{rupees(p.price)}</span>
                    {p.hours_of_work ? (
                      <span className="flex items-center gap-1 text-xs text-[var(--muted)]">
                        <Clock size={12} /> {p.hours_of_work}h of work
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </main>

        <footer className="mt-20 flex flex-col items-center text-center text-sm text-[var(--muted)]">
          <Mark size={26} bare />
          <p className="mt-2 max-w-xs">{BRAND.name} helps artisans tell their own story. Sales go to the maker.</p>
        </footer>
      </div>

      {open && <ProductView product={open} maker={maker} onClose={() => setOpen(null)} onAsk={() => setAsk(open)} />}
      <AskSheet open={ask !== undefined} product={ask ?? null} maker={maker} onClose={() => setAsk(undefined)} />
      <FollowSheet open={follow} maker={maker} onClose={() => setFollow(false)} />
    </div>
  );
}

function ProductView({ product, maker, onClose, onAsk }: { product: PublicProduct; maker: PublicMaker; onClose: () => void; onAsk: () => void }) {
  const hindi = useLang() === "hi";
  const media = [...(product.reel_url ? [product.reel_url] : []), ...product.images];
  const [index, setIndex] = useState(0);
  const current = media[index];
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={product.title_en ?? "Piece"}>
      <button aria-label="Close" className="kh-scrim absolute inset-0 bg-[#2a1611]/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="kh-sheet relative grid max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-[32px] bg-[var(--paper)] md:grid-cols-2 md:rounded-[32px]">
        <button aria-label="Close" onClick={onClose} className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur">
          <X size={20} />
        </button>
        <div className="bg-black">
          {current?.endsWith(".mp4") ? (
            <video key={current} src={current} autoPlay muted loop playsInline controls className="kh-fade aspect-[4/5] max-h-[55dvh] w-full object-contain md:max-h-none" />
          ) : current ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={current} src={current} alt="" className="kh-fade aspect-[4/5] max-h-[55dvh] w-full object-cover md:max-h-none" />
          ) : null}
          {media.length > 1 && (
            <div className="flex gap-2 bg-[var(--ink)] p-2">
              {media.map((m, i) => (
                <button key={m} onClick={() => setIndex(i)} className={`h-14 w-14 overflow-hidden rounded-lg ${i === index ? "ring-2 ring-[var(--haldi)]" : "opacity-60"}`}>
                  {m.endsWith(".mp4") ? (
                    <span className="grid h-full w-full place-items-center bg-[var(--kattha)] text-white"><Play size={18} /></span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m} alt="" className="h-full w-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-4 p-6">
          <div>
            <h3 className="text-[2rem]">{product.title_en || product.title_hi}</h3>
            {hindi && product.title_hi && product.title_en && <p className="text-lg text-[var(--muted)]">{product.title_hi}</p>}
          </div>
          <p className="num text-[2.6rem] leading-none">{rupees(product.price)}</p>
          {product.story && <p className="text-[1.05rem] leading-relaxed">{product.story}</p>}
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {product.material && (
              <div className="kh-card p-3">
                <dt className="text-[var(--muted)]">Material</dt>
                <dd className="font-bold">{product.material}</dd>
              </div>
            )}
            {product.hours_of_work ? (
              <div className="kh-card p-3">
                <dt className="text-[var(--muted)]">Hours of handwork</dt>
                <dd className="font-bold">{product.hours_of_work}</dd>
              </div>
            ) : null}
          </dl>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="kh-btn kh-btn-primary flex-1" onClick={onAsk}>
              <MessageCircle size={18} /> Ask about this
            </button>
            {product.has_passport && (
              <Link href={`/p/${product.id}`} className="kh-btn kh-btn-ghost flex-1">
                <ShieldCheck size={18} /> See its passport
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AskSheet({ open, product, maker, onClose }: { open: boolean; product: PublicProduct | null; maker: PublicMaker; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", phone: "", city: "", message: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.enquire({
        slug: maker.slug,
        product_id: product?.id,
        name: form.name,
        phone: form.phone,
        city: form.city || undefined,
        message: form.message,
        language: navigator.language.slice(0, 2),
        consent_contact: form.consent,
      });
      toast(r.message);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Ask ${maker.name.split(" ")[0]}`}>
      {product && <p className="kh-chip mb-3">{product.title_en || product.title_hi}</p>}
      <p className="mb-3 text-sm text-[var(--muted)]">Write in any language. {maker.name.split(" ")[0]} reads it in their own language and replies on WhatsApp.</p>
      <div className="space-y-3">
        <input className="kh-input" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <input className="kh-input" inputMode="tel" placeholder="WhatsApp number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input className="kh-input" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </div>
        <textarea className="kh-input min-h-28" placeholder="Is it available? Can it be made in blue?" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--clay)]" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
          <span>{maker.name} may contact me on this number about my question. Nothing else.</span>
        </label>
        {error && <ErrorNote message={error} />}
        <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={busy || !form.name.trim() || form.phone.replace(/\D/g, "").length < 10 || !form.message.trim() || !form.consent} onClick={send}>
          {busy ? <Loader2 className="kh-spin" /> : <MessageCircle />} Send
        </button>
      </div>
    </Sheet>
  );
}

function FollowSheet({ open, maker, onClose }: { open: boolean; maker: PublicMaker; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", phone: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.follow({ slug: maker.slug, name: form.name, phone: form.phone, consent_marketing: form.consent, language: navigator.language.slice(0, 2) });
      toast(r.message);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Follow ${maker.name.split(" ")[0]}`}>
      <p className="mb-3 text-sm text-[var(--muted)]">Hear when something new is ready. At most one message a week; reply STOP any time.</p>
      <div className="space-y-3">
        <input className="kh-input" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="kh-input" inputMode="tel" placeholder="WhatsApp number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--clay)]" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
          <span>Send me {maker.name}’s new work on WhatsApp.</span>
        </label>
        {error && <ErrorNote message={error} />}
        <button className="kh-btn kh-btn-dark kh-btn-lg w-full" disabled={busy || !form.name.trim() || form.phone.replace(/\D/g, "").length < 10 || !form.consent} onClick={send}>
          {busy ? <Loader2 className="kh-spin" /> : <Bell />} Follow
        </button>
      </div>
    </Sheet>
  );
}
