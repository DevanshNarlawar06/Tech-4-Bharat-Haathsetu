import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, Download, Hand, Heart, IndianRupee, Languages, MessageCircle, Send, ShieldCheck } from "lucide-react";

import { BrandWordmark } from "@/components/brand-wordmark";
import { Mark, PassportCover } from "@/components/katha/ui";
import { CRAFTS } from "@/content/crafts";
import { COPY, type Copy, LOCALES, type Locale, resolveLocale } from "@/content/home";
import { isRtl } from "@/i18n/languages";
import { BRAND } from "@/lib/brand";

import { FilmPlayer } from "./film-player";
import { OpenInApp } from "./open-in-app";
import "./landing.css";

export const metadata: Metadata = {
  title: { absolute: `${BRAND.name} · ${BRAND.headline}` },
  description: BRAND.description,
};

/* A demo passport to link to from the landing page, if the deploy has one. */
const DEMO_PASSPORT = process.env.NEXT_PUBLIC_DEMO_PASSPORT_URL;

const photo = (id: string) => `/media/crafts/${id}.webp`;

export default async function Landing({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const locale = resolveLocale((await searchParams).lang);
  const t = COPY[locale];

  return (
    <div lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} className="lp relative overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-black focus:px-4 focus:py-2 focus:text-white">
        {t.skip}
      </a>
      <OpenInApp />
      <Nav t={t} locale={locale} />
      <main id="main">
        <Hero t={t} locale={locale} />
        <Film t={t} />
        <How t={t} />
        <Reel t={t} locale={locale} />
        <Passport t={t} />
        <Promises t={t} />
        <Closing t={t} locale={locale} />
      </main>
      <Footer t={t} />
    </div>
  );
}

/* Hindi has no italic serif to borrow, so the accent there is colour only. */
function Accent({ children, locale, className = "" }: { children: React.ReactNode; locale: Locale; className?: string }) {
  return <span className={`${locale === "en" ? "accent" : ""} ${className}`}>{children}</span>;
}

/* ---------- Nav ---------- */

function Nav({ t, locale }: { t: Copy; locale: Locale }) {
  return (
    <header className="lp-nav">
      <div>
        <Link href={`/?lang=${locale}`} className="lp-pill" aria-label={`${BRAND.name} home`}>
          <Mark size={24} />
          <span className="lp-hide-xs">
            <BrandWordmark height={17} />
          </span>
        </Link>
        <div className="mx-auto hidden md:block">
          <nav className="lp-pill" aria-label="Main">
            <a href="#film">{t.nav.film}</a>
            <a href="#how">{t.nav.how}</a>
            <a href="#passport">{t.nav.passport}</a>
            <Link href="/console">{t.nav.console}</Link>
          </nav>
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <details className="lp-lang">
            <summary className="lp-pill lp-pill-tight" aria-label="Language">
              <Languages size={16} aria-hidden />
              <span lang={locale}>{LOCALES.find((l) => l.code === locale)?.label}</span>
            </summary>
            <div className="lp-lang-menu" role="list">
              {LOCALES.map((l) => (
                <Link
                  key={l.code}
                  role="listitem"
                  href={`/?lang=${l.code}`}
                  lang={l.code}
                  aria-current={l.code === locale ? "true" : undefined}
                >
                  <span>{l.label}</span>
                  <small>{l.english}</small>
                </Link>
              ))}
            </div>
          </details>
          <Link href={`/studio?lang=${locale}`} className="lp-btn lp-btn-dark lp-btn-sm">
            {t.cta}
            <span className="lp-btn-dot">
              <ArrowRight size={16} />
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ---------- Hero ---------- */

const HERO_CARDS = [
  { id: "c077", style: { left: "4%", top: "18%", width: 150, height: 150, "--r": "-8deg", "--d": 0 } },
  { id: "c021", style: { left: "13%", top: "62%", width: 120, height: 150, "--r": "6deg", "--d": 1 } },
  { id: "c101", style: { right: "5%", top: "16%", width: 140, height: 175, "--r": "7deg", "--d": 2 } },
  { id: "c160", style: { right: "12%", top: "60%", width: 160, height: 130, "--r": "-5deg", "--d": 3 } },
];

function Hero({ t, locale }: { t: Copy; locale: Locale }) {
  return (
    <section className="relative px-5 pb-16 pt-40 text-center sm:pt-48">
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden min-[1300px]:block">
        {HERO_CARDS.map((c) => (
          <div key={c.id} className="lp-card" style={c.style as React.CSSProperties}>
            <img src={photo(c.id)} alt="" loading="eager" />
          </div>
        ))}
      </div>
      <div className="relative mx-auto max-w-4xl">
        <p className="kh-rise lp-eyebrow">{t.hero.eyebrow}</p>
        <h1 className="kh-rise mt-6 text-[3.2rem] sm:text-[4.8rem] lg:text-[6rem]" style={{ animationDelay: "60ms" }}>
          {t.hero.title[0]}
          <br />
          <Accent locale={locale} className="text-[var(--clay)]">
            {t.hero.title[1]}
          </Accent>
        </h1>
        <p className="kh-rise soft mx-auto mt-7 max-w-xl text-[1.15rem] leading-relaxed sm:text-[1.25rem]" style={{ animationDelay: "120ms" }}>
          {t.hero.body}
        </p>
        <div className="kh-rise mt-10 flex flex-wrap justify-center gap-3" style={{ animationDelay: "180ms" }}>
          <Link href={`/studio?lang=${locale}`} className="lp-btn lp-btn-dark">
            {t.hero.primary}
            <span className="lp-btn-dot">
              <ArrowRight size={18} />
            </span>
          </Link>
          <a href={BRAND.bazaar} className="lp-btn lp-btn-light">
            {t.hero.secondary}
            <span className="lp-btn-dot">
              <ArrowUpRight size={18} />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------- Film ---------- */

function Film({ t }: { t: Copy }) {
  return (
    <section id="film" className="scroll-mt-24 px-4 pb-28 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <FilmPlayer sound={t.film.sound} mute={t.film.mute} />
      </div>
    </section>
  );
}

/* ---------- How it works: "We listen" ---------- */

function How({ t }: { t: Copy }) {
  return (
    <section id="how" className="scroll-mt-24 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-28 sm:py-36">
        <div className="grid gap-10 md:grid-cols-[1fr_1.1fr] md:items-end">
          <div>
            <p className="lp-eyebrow">{t.how.eyebrow}</p>
            <h2 className="mt-5 text-[2.8rem] sm:text-[4rem]">{t.how.title}</h2>
          </div>
          <div className="relative hidden h-56 md:block" aria-hidden>
            {[
              { id: "c009", style: { left: "6%", top: "8%", width: 120, height: 120, "--r": "-6deg", "--d": 0 } },
              { id: "c064", style: { left: "38%", top: "26%", width: 150, height: 150, "--r": "3deg", "--d": 1 } },
              { id: "c033", style: { left: "72%", top: "0%", width: 120, height: 140, "--r": "8deg", "--d": 2 } },
            ].map((c) => (
              <div key={c.id} className="lp-card" style={c.style as React.CSSProperties}>
                <img src={photo(c.id)} alt="" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
        <ol className="mt-20 grid gap-12 md:grid-cols-3 md:gap-10">
          {t.how.steps.map((s, i) => (
            <li key={s.title} className="lp-rule pt-7">
              <span className="num text-[0.95rem] text-[var(--clay)]">0{i + 1}</span>
              <h3 className="mt-4 text-[2rem]">{s.title}</h3>
              <p className="soft mt-3 max-w-xs text-[1.08rem] leading-relaxed">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Reel (clay field) ---------- */

function Reel({ t, locale }: { t: Copy; locale: Locale }) {
  const cards = [
    { id: "c009", style: { left: "6%", top: "10%", width: 170, height: 200, "--r": "-4deg", "--d": 0 } },
    { id: "c033", style: { left: "10%", bottom: "8%", width: 150, height: 170, "--r": "-10deg", "--d": 2 } },
    { id: "c101", style: { right: "6%", top: "8%", width: 160, height: 190, "--r": "-7deg", "--d": 1 } },
    { id: "c046", style: { right: "9%", bottom: "6%", width: 190, height: 220, "--r": "2deg", "--d": 3 } },
  ];
  return (
    <section className="lp-field-clay lp-on-field relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden xl:block">
        {cards.map((c) => (
          <div key={c.id} className="lp-card" style={c.style as React.CSSProperties}>
            <img src={photo(c.id)} alt="" loading="lazy" />
          </div>
        ))}
      </div>
      <div className="relative mx-auto grid max-w-5xl items-center gap-16 px-5 py-28 sm:py-36 md:grid-cols-2">
        <div className="mx-auto" aria-hidden>
          <ReelPhone t={t} />
        </div>
        <div>
          <p className="lp-eyebrow">{t.reel.eyebrow}</p>
          <h2 className="mt-5 text-[2.8rem] sm:text-[3.8rem]">
            {t.reel.title[0]}
            <br />
            <Accent locale={locale} className="soft">
              {t.reel.title[1]}
            </Accent>
          </h2>
          <p className="mt-7 max-w-md text-[1.1rem] leading-relaxed text-white/80">{t.reel.body}</p>
        </div>
      </div>
    </section>
  );
}

function ReelPhone({ t }: { t: Copy }) {
  return (
    <div className="lp-phone">
      <div className="lp-phone-screen">
        <div className="absolute left-1/2 top-2.5 z-10 h-7 w-24 -translate-x-1/2 rounded-full bg-[#18100d]" />
        <div className="absolute inset-x-4 top-12 z-10 flex gap-1.5">
          {[1, 1, 0.4, 0].map((f, i) => (
            <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
              <span className="block h-full bg-white" style={{ width: `${f * 100}%` }} />
            </span>
          ))}
        </div>
        <img src={photo("c077")} alt="" className="absolute inset-x-0 top-[18%] mx-auto w-[86%] rounded-2xl mix-blend-multiply" />
        <div className="absolute right-4 top-[56%] flex flex-col gap-4 text-white">
          <Heart size={22} />
          <MessageCircle size={22} />
        </div>
        <div className="absolute inset-x-4 bottom-20 text-left text-white">
          <p className="text-[1.05rem] font-semibold tracking-[-0.02em]">{t.reel.caption}</p>
          <p className="mt-0.5 flex items-center justify-between text-[0.8rem] text-white/80">
            {t.reel.maker} <Send size={18} />
          </p>
        </div>
        <span className="absolute inset-x-4 bottom-5 grid h-11 place-items-center rounded-full bg-white text-[0.85rem] font-medium text-[#1d1d1f]">
          {t.reel.share}
        </span>
        <span className="absolute left-4 top-16 rounded-full bg-black/35 px-2.5 py-1 text-[0.68rem] font-medium text-white">{t.reel.sample}</span>
      </div>
    </div>
  );
}

/* ---------- Passport (indigo field) ---------- */

function Passport({ t }: { t: Copy }) {
  const icons = [Hand, BadgeCheck, IndianRupee];
  return (
    <section id="passport" className="lp-field-indigo lp-on-field relative scroll-mt-16 overflow-hidden">
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 px-5 py-28 sm:py-36 md:grid-cols-2 [&>*]:min-w-0">
        <div>
          <p className="lp-eyebrow">{t.passport.eyebrow}</p>
          <h2 className="mt-5 text-[2.6rem] sm:text-[3.6rem]">{t.passport.title}</h2>
          <p className="mt-7 max-w-lg text-[1.1rem] leading-relaxed text-white/80">{t.passport.body}</p>
          <ul className="mt-10 space-y-0">
            {t.passport.points.map((pt, i) => {
              const Icon = icons[i];
              return (
                <li key={pt} className="flex items-center gap-4 border-t border-white/15 py-4 text-[1.08rem]">
                  <Icon size={19} className="shrink-0 text-white/70" />
                  {pt}
                </li>
              );
            })}
          </ul>
          {DEMO_PASSPORT && (
            <a href={DEMO_PASSPORT} className="lp-btn lp-btn-light mt-10">
              <ShieldCheck size={18} /> {t.passport.open}
              <span className="lp-btn-dot">
                <ArrowUpRight size={16} />
              </span>
            </a>
          )}
        </div>
        <div className="relative mx-auto w-full max-w-[420px] rotate-[-3deg]">
          <span className="absolute -top-3 right-6 z-10 rounded-full bg-white px-3 py-1 text-xs font-medium text-[var(--field-indigo)]">
            {t.passport.sample}
          </span>
          <div className="rounded-[28px] shadow-[0_50px_80px_-30px_rgba(0,10,60,0.7)]">
            <PassportCover
              id="7f3c2a91-5e44-4b1c-9d2e-a0b6c18e4f21"
              title="Sujani embroidered stole"
              maker="Meena Devi"
              place="Madhubani, Bihar"
              hours={18}
              craft="Sujani embroidery"
              issued="2026-12-09T10:00:00Z"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Promise ---------- */

function Promises({ t }: { t: Copy }) {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-28 sm:py-36">
        <p className="lp-eyebrow">{t.promise.eyebrow}</p>
        <h2 className="mt-5 max-w-3xl text-[2.8rem] sm:text-[4rem]">{t.promise.title}</h2>
        <div className="mt-20 grid gap-12 md:grid-cols-3 md:gap-10">
          {t.promise.items.map((p, i) => (
            <div key={p.title} className="lp-rule pt-7">
              <span className="num text-[0.95rem] text-[var(--clay)]">0{i + 1}</span>
              <h3 className="mt-4 text-[1.7rem]">{p.title}</h3>
              <p className="soft mt-3 text-[1.05rem] leading-relaxed">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Closing: the film's end card ---------- */

function Closing({ t, locale }: { t: Copy; locale: Locale }) {
  return (
    <section className="px-5 py-32 text-center sm:py-44">
      <BrandWordmark height={96} className="mx-auto max-w-full" style={{ height: "auto", width: "min(620px, 86vw)" }} />
      <p className="soft mt-7 text-[1.15rem] sm:text-[1.35rem]">{t.closing.tagline}</p>
      <h2 className="mx-auto mt-16 max-w-2xl text-[2rem] sm:text-[2.6rem]">{t.closing.title}</h2>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href={`/studio?lang=${locale}`} className="lp-btn lp-btn-dark">
          {t.closing.primary}
          <span className="lp-btn-dot">
            <ArrowRight size={18} />
          </span>
        </Link>
        <a href={BRAND.apk} className="lp-btn lp-btn-light lp-btn-plain">
          <Download size={18} /> {t.closing.apk}
        </a>
      </div>
    </section>
  );
}

/* ---------- Footer ---------- */

function Footer({ t }: { t: Copy }) {
  return (
    <footer className="lp-rule">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-black/55 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Mark size={28} />
          <span>
            <BrandWordmark height={15} className="text-[#1d1d1f]" />
            <span className="mt-1 block">{BRAND.taglineHi}</span>
          </span>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
          <Link href="/console" className="hover:text-black">
            {t.footer.console}
          </Link>
          <a href={BRAND.repo} className="hover:text-black">
            {t.footer.code}
          </a>
        </nav>
        <p>{t.footer.note}</p>
      </div>
      <details className="mx-auto max-w-6xl px-5 pb-10 text-xs text-black/45">
        <summary className="cursor-pointer">{t.footer.photos}</summary>
        <ul className="mt-3 grid gap-1 sm:grid-cols-2">
          {CRAFTS.map((c) => (
            <li key={c.id}>
              {c.craft}: {c.artist}, {c.license},{" "}
              <a className="underline" href={`https://commons.wikimedia.org/wiki/${encodeURIComponent(c.file.replace(/ /g, "_"))}`}>
                {c.file.replace(/^File:/, "")}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </footer>
  );
}
