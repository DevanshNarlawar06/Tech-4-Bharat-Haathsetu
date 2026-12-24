"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, ChevronRight, Mic, Package } from "lucide-react";

import { LanguagePicker } from "@/components/katha/language-picker";
import { Bi, CountUp, Empty, ErrorNote, One, Shell, Skeleton, T, vars } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import { api, type Home, type Kit, rupees } from "@/lib/katha/api";

/* Home is three things, in order of how often she needs them:
   1. speak about a new piece (the one big button),
   2. anything waiting for her yes,
   3. her pieces.
   This week's numbers sit in one quiet line; nothing else competes. */
export default function StudioHome() {
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .home()
      .then((h) => {
        setHome(h);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const lang = useLang();
  // Her own script when she has one and her screen is not in English: "सुनीता", not "Sunita".
  const shownName = lang !== "en" && home?.name_local ? home.name_local : home?.name;
  const firstName = shownName && shownName !== "New artisan" ? shownName.split(" ")[0] : null;
  const week = home?.week ?? {};
  const waiting = home?.pending_approvals ?? [];

  return (
    <Shell glow tabs={{ badge: home?.new_enquiries }} listen={{
        hi: "नमस्ते! कुछ नया बनाया? बड़ा माइक दबाइए और उसके बारे में बोलिए। नीचे आपकी चीज़ें हैं। सवाल वाले टैब में ख़रीदारों के सवाल हैं।",
        en: "Welcome! Made something new? Tap the big microphone and tell us about it. Your pieces are below. Questions from buyers are in the Messages tab.",
      }}>
      <header className="flex items-center gap-3 pt-5">
        {home?.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={home.avatar_url} alt="" className="h-11 w-11 rounded-full object-cover" />
        ) : (
          <span className="display grid h-11 w-11 place-items-center rounded-full bg-[var(--ink)] text-lg text-[var(--paper)]">
            {(firstName ?? "H").slice(0, 1)}
          </span>
        )}
        <p className="kh-fade min-w-0 flex-1 text-[1.05rem] leading-tight">
          {/* Only the greeting is translated: a name must never go through the translator. */}
          <Bi hi="नमस्ते" en="Welcome back" />
          {firstName && <span className="block truncate font-semibold">{firstName}</span>}
        </p>
        <span data-help="language" className="rounded-full">
          <LanguagePicker onChange={(code) => api.updateProfile({ preferred_language: code }).catch(() => {})} />
        </span>
      </header>

      {/* 1. Speak */}
      <section className="flex flex-col items-center pb-2 pt-10 text-center">
        <h1 className="kh-rise text-[2.2rem]">
          <Bi hi="आज क्या बनाया?" en="What did you make today?" className="[&>[data-second]]:mt-1 [&>[data-second]]:text-base" />
        </h1>
        <Link
          href="/studio/new"
          data-help="speak"
          aria-label="Speak about a new piece · नई चीज़ के बारे में बोलिए"
          className="kh-pop group relative mt-8 grid h-40 w-40 place-items-center rounded-full"
          style={vars({ "--i": 2 })}
        >
          <span className="absolute inset-0 rounded-full bg-[var(--clay-bright)] opacity-15 transition-transform duration-500 group-hover:scale-110" />
          <span className="absolute inset-4 rounded-full bg-[var(--clay-bright)] opacity-20 transition-transform duration-500 group-hover:scale-105" />
          <span className="relative grid h-24 w-24 place-items-center rounded-full bg-[var(--clay)] text-white shadow-[0_18px_40px_-12px_rgba(194,73,26,0.8)] transition-transform duration-300 group-active:scale-95">
            <Mic size={40} />
          </span>
        </Link>
        <p className="kh-rise display mt-4 text-xl" style={vars({ "--i": 3 })}>
          <Bi hi="दबाइए और बोलिए" en="Tap and tell us about a new piece" className="[&>[data-second]]:mt-1 [&>[data-second]]:font-[var(--font-body)] [&>[data-second]]:text-sm" />
        </p>
      </section>

      {error && (
        <div className="mt-6">
          <ErrorNote message={error} onRetry={load} />
        </div>
      )}

      {/* This week, in one line */}
      <section data-help="week" className="kh-rise kh-card mt-8 px-2 pb-4 pt-3" style={vars({ "--i": 4 })}>
        <p className="mb-3 text-center text-sm text-[var(--muted)]"><T k="इस हफ़्ते · This week" /></p>
        <div className="grid grid-cols-3 divide-x divide-[var(--line)] text-center">
        {[
          { k: "opens", hi: "लोगों ने देखा", en: "views" },
          { k: "enquiry", hi: "सवाल", en: "asked" },
          { k: "earned", hi: "कमाई", en: "earned", money: true },
        ].map((s) =>
          home ? (
            <div key={s.k} className="px-2">
              <div className="num text-[1.7rem] leading-none">
                <CountUp value={week[s.k] ?? 0} prefix={s.money ? "₹" : ""} />
              </div>
              <div className="mt-1.5 text-[0.85rem] leading-tight"><One hi={s.hi} en={s.en} /></div>
            </div>
          ) : (
            <div key={s.k} className="px-3">
              <Skeleton className="mx-auto h-12 w-full" />
            </div>
          ),
        )}
        </div>
      </section>

      {/* 2. Waiting for her yes */}
      {waiting.length > 0 && (
        <Link
          href={`/studio/kit/${waiting[0].kit_id}#share`}
          className="kh-rise kh-lift mt-3 flex items-center gap-4 rounded-[24px] bg-[var(--ink)] p-4 text-[var(--paper)]"
          style={vars({ "--i": 5 })}
        >
          <span className="num grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--haldi)] text-xl text-[var(--ink)]">
            {waiting.length}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block font-semibold"><One hi="आपकी हाँ चाहिए" en="We need your yes" /></span>
            <span className="text-sm opacity-75">{waiting.length === 1 ? "A post is" : `${waiting.length} posts are`} waiting for your yes</span>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}

      {/* 3. Her pieces */}
      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[1.35rem]"><One hi="आपकी चीज़ें" en="Your pieces" /></h2>
          {!!home?.kits.length && <span className="num text-sm text-[var(--muted)]">{home.kits.length}</span>}
        </div>
        {!home && !error && (
          <div className="space-y-3">
            <Skeleton className="h-[92px]" />
            <Skeleton className="h-[92px]" />
          </div>
        )}
        {home && home.kits.length === 0 && (
          <div className="kh-card">
            <Empty icon={Package} hi="अभी कुछ नहीं" en="Your first piece will appear here. Tap the orange button above to begin." />
          </div>
        )}
        <div className="space-y-3">
          {home?.kits.map((k, i) => <PieceRow key={k.id} kit={k} i={i} />)}
        </div>
      </section>
    </Shell>
  );
}

function PieceRow({ kit: k, i }: { kit: Kit; i: number }) {
  // A photo that will not load gives way to her next one, then to an icon.
  const [failed, setFailed] = useState<string[]>([]);
  const img = [k.post_image_url, ...k.image_urls].find((u) => u && !failed.includes(u));
  const hindi = useLang() === "hi";
  const title = hindi
    ? k.product?.title_hi || k.product?.title_en || "नई चीज़"
    : k.product?.title_en || k.product?.title_hi || "New piece";
  return (
    <Link href={`/studio/kit/${k.id}`} className="kh-rise kh-card kh-lift flex items-center gap-3.5 p-2.5 pr-4" style={vars({ "--i": i })}>
      <span className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[18px] bg-[var(--sand)]">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={img} src={img} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed((f) => [...f, img])} />
        ) : (
          <Package size={24} aria-hidden className="absolute inset-0 m-auto text-[var(--muted)]" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1 font-semibold">{title}</span>
        <span className="num mt-0.5 block text-[1.15rem]">{k.status === "ready" ? rupees(k.product?.price) : "…"}</span>
        <span className="mt-1 flex flex-wrap gap-1.5">
          {k.status === "processing" && <span className="kh-tag kh-tag-wait"><T k="बन रहा है · Making" /></span>}
          {k.status === "failed" && <span className="kh-tag kh-tag-bad"><T k="रुका · Stopped" /></span>}
          {k.status === "ready" && k.has_passport && (
            <span className="kh-tag kh-tag-ok">
              <BadgeCheck size={13} /> Passport
            </span>
          )}
          {k.reel_url && <span className="kh-tag bg-[var(--sand)]">▶ Reel</span>}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-[var(--muted)]" />
    </Link>
  );
}
