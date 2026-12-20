"use client";

/* The AI price suggestion: what the market pays, one price, and every reason
   for it. It only suggests. Her price changes when she taps, never before. */

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, ExternalLink, Loader2, Sparkles } from "lucide-react";

import { ErrorNote, Listen, One, StepList, T, useBilingual } from "@/components/katha/ui";
import { useLang } from "@/i18n/client";
import { api, type Job, type MarketPiece, type PriceAdvice, rupees } from "@/lib/katha/api";

const POLL_MS = 2000;

/** `stamp` changes when the piece is ready or its costs change: the server may
    have started a check by itself, so look again. */
export function usePriceAdvice(kitId: string, stamp: string) {
  const [view, setView] = useState<PriceAdvice | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback((v: PriceAdvice) => {
    setView(v);
    setJob(v.job ?? null);
  }, []);

  useEffect(() => {
    let gone = false;
    // Without it she still has the price from her own costs, so stay quiet.
    api.priceAdvice(kitId).then((v) => !gone && show(v)).catch(() => {});
    return () => {
      gone = true;
    };
  }, [kitId, stamp, show]);

  useEffect(() => {
    if (!job) return;
    let gone = false;
    const t = setTimeout(async () => {
      try {
        const next = await api.job(job.id);
        if (gone) return;
        if (next.status === "done") {
          const v = await api.priceAdvice(kitId);
          if (!gone) show(v);
        } else if (next.status === "failed") {
          setError(next.error ?? "We could not check the market just now.");
          setJob(null);
        } else setJob(next);
      } catch {
        // One dropped request on a weak signal: a new copy makes it poll again.
        if (!gone) setJob({ ...job });
      }
    }, POLL_MS);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [job, kitId, show]);

  const ask = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      show(await api.askPriceAdvice(kitId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [kitId, show]);

  return { view, job, busy, error, ask };
}

/** One line on the piece's own page: what the AI is doing, or what it found. */
export function PriceAdviceLine({ state: { view, job }, price }: { state: ReturnType<typeof usePriceAdvice>; price?: number | null }) {
  const advice = view?.advice;
  if (job)
    return (
      <span className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]">
        <Loader2 size={15} className="kh-spin shrink-0" /> <One hi="AI बाज़ार का दाम देख रहा है" en="The AI is checking market prices" />
      </span>
    );
  const found: [string, string] | null =
    advice?.outcome === "below_floor"
      ? ["बाज़ार में दाम कम है। देखिए क्या करें।", "The market pays less than this. See what to do."]
      : advice?.price != null && advice.price !== price
        ? [`AI का सुझाव ${rupees(advice.price)}। देखिए क्यों।`, `AI suggests ${rupees(advice.price)}. See why.`]
        : null;
  return (
    found && (
      <span className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-[#7a4b05]">
        <Sparkles size={15} className="shrink-0" /> <One hi={found[0]} en={found[1]} />
      </span>
    )
  );
}

const SURE: Record<string, [string, string]> = {
  high: ["पक्का", "High"],
  medium: ["ठीक-ठाक", "Medium"],
  low: ["कम", "Low"],
};

export function PriceAdviceCard({
  state: { view, job, busy, error, ask },
  price,
  saving,
  onUse,
}: {
  state: ReturnType<typeof usePriceAdvice>;
  price: number;
  saving: boolean;
  onUse: (price: number) => void;
}) {
  const lang = useLang();
  const advice = view?.advice;
  // Read as words: a voice says "₹" and commas badly.
  const plain = (text: string, word: string) => text.replace(/₹([\d,]+)/g, (_, n: string) => `${n.replace(/,/g, "")} ${word}`);
  const [heard] = useBilingual(
    (advice?.reasons ?? []).map((r) => plain(r.hi, "रुपये")).join(" "),
    (advice?.reasons ?? []).map((r) => plain(r.en, "rupees")).join(" "),
  );
  if (!view || (!view.available && !advice)) return null;

  if (job)
    return (
      <div className="mt-6">
        <p className="mb-3 text-center text-[var(--muted)]">
          <One
            hi="AI बाज़ार देख रहा है। दो-तीन मिनट लग सकते हैं। रुकना ज़रूरी नहीं, आप आगे बढ़ सकते हैं।"
            en="The AI is checking the market. It can take a few minutes. You do not have to wait."
          />
        </p>
        <StepList steps={job.steps} />
      </div>
    );

  if (!advice)
    return (
      <div className="mt-6 rounded-[22px] border border-[var(--line-strong)] p-4">
        <Label />
        <p className="mt-2">
          <One
            hi="AI देखेगा कि ऐसी चीज़ें बाज़ार में कितने की बिकती हैं। दाम आप ही तय करें।"
            en="The AI looks up what pieces like yours sell for. You decide the price."
          />
        </p>
        {error && (
          <div className="mt-3">
            <ErrorNote message={error} />
          </div>
        )}
        <button type="button" className="kh-btn kh-btn-ghost mt-3 w-full" onClick={ask} disabled={busy}>
          {busy ? <Loader2 size={18} className="kh-spin" /> : <Sparkles size={18} />} <T k="बाज़ार का दाम देखें · Check market prices" />
        </button>
      </div>
    );

  const findings = view.findings;
  const retail = findings?.pieces.filter((p) => p.kind === "retail") ?? [];
  const bulk = findings?.pieces.filter((p) => p.kind === "bulk") ?? [];
  const facts = [...(findings?.demand ?? []), ...(findings?.materials ?? [])];
  const sure = SURE[advice.confidence];

  return (
    <section className="mt-6 rounded-[22px] border border-[var(--line-strong)] bg-[var(--surface)] p-4" aria-label="AI suggestion">
      <div className="flex items-center justify-between gap-3">
        <Label sample={findings?.sample} />
        {advice.reasons.length > 0 && <Listen text={heard} lang={lang} />}
      </div>

      {advice.price != null && (
        <>
          <p className="num mt-1 text-[2.4rem] leading-none">{rupees(advice.price)}</p>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            <One hi="भरोसा" en="How sure" />: <b><One hi={sure[0]} en={sure[1]} /></b>
          </p>
        </>
      )}

      <ul className="mt-3 space-y-2">
        {advice.reasons.map((r) => (
          <li key={r.en}>
            <One hi={r.hi} en={r.en} />
          </li>
        ))}
      </ul>

      {advice.price != null && (
        <button
          type="button"
          className="kh-btn kh-btn-primary mt-4 w-full"
          disabled={saving || advice.price === price}
          onClick={() => onUse(advice.price!)}
        >
          <Check size={18} />{" "}
          {advice.price === price ? <T k="यही आपका दाम है · This is your price" /> : <T k={`${rupees(advice.price)} रखें · Use ${rupees(advice.price)}`} />}
        </button>
      )}

      <details className="group mt-3 border-t border-[var(--line)] pt-3">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between font-semibold">
          <span><T k="AI ने क्या देखा · What the AI looked at" /></span>
          <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <p className="text-sm text-[var(--muted)]">
          <One hi="इनसे मिलाया" en="Compared with" />: {view.compared_with}
          {view.checked_at && ` · ${new Date(view.checked_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
        </p>
        <Listings hi="ऐसी चीज़ें" en="Similar pieces" rows={retail} />
        <Listings hi="थोक के दाम, एक पीस का" en="Bulk prices, for one piece" rows={bulk} />
        {!!findings?.rejected.length && (
          <>
            <h4 className="mt-4 font-semibold"><One hi="इन्हें छोड़ दिया" en="Left out, and why" /></h4>
            <ul className="mt-1 divide-y divide-[var(--line)]">
              {findings.rejected.map((r, i) => (
                <li key={i} className="py-2 text-sm">
                  <span className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{r.title}</span>
                    {r.price != null && <span className="num shrink-0">{rupees(r.price)}</span>}
                  </span>
                  <span className="text-[var(--muted)]"><One hi={r.reason_hi || r.reason} en={r.reason} /></span>
                </li>
              ))}
            </ul>
          </>
        )}
        {facts.length > 0 && (
          <>
            <h4 className="mt-4 font-semibold"><One hi="बाज़ार की ख़बर" en="Market news" /></h4>
            <p className="text-sm text-[var(--muted)]"><One hi="दाम के हिसाब में शामिल नहीं" en="Not used to work out the price" /></p>
            <ul className="mt-1 space-y-2 text-sm">
              {facts.map((f, i) => (
                <li key={i}>
                  <One hi={f.note_hi || f.note} en={f.note} />{" "}
                  <a href={f.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
                    <One hi="स्रोत" en="Source" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      {!view.fresh && view.available && (
        <button type="button" className="kh-btn kh-btn-ghost kh-btn-sm mt-3 w-full" onClick={ask} disabled={busy}>
          {busy ? <Loader2 size={16} className="kh-spin" /> : <Sparkles size={16} />}{" "}
          <T k="यह जाँच पुरानी है, फिर से देखें · This check is old, look again" />
        </button>
      )}
    </section>
  );
}

function Label({ sample }: { sample?: boolean }) {
  return (
    <span className="kh-tag bg-[var(--haldi-soft)] text-[#7a4b05]">
      <Sparkles size={14} /> <One hi="AI का सुझाव" en="AI suggestion" />
      {sample && " (sample data)"}
    </span>
  );
}

const CHECKED: Record<MarketPiece["check"], [string, string]> = {
  price_seen: ["दाम पन्ने पर मिला", "Price found on the page"],
  opened: ["पन्ना खुला, दाम नहीं दिखा", "Page opens, price not seen"],
  unchecked: ["पन्ना जाँच नहीं पाए", "Page could not be checked"],
};

function Listings({ hi, en, rows }: { hi: string; en: string; rows: MarketPiece[] }) {
  if (!rows.length) return null;
  return (
    <>
      <h4 className="mt-4 font-semibold"><One hi={hi} en={en} /></h4>
      <ul className="mt-1 divide-y divide-[var(--line)]">
        {rows.map((p) => (
          <li key={p.url + p.title}>
            <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="flex justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block break-words">
                  {p.title} <ExternalLink size={12} className="inline" />
                </span>
                <span className="text-[var(--muted)]">
                  {p.shop} · <One hi={CHECKED[p.check][0]} en={CHECKED[p.check][1]} />
                  {p.min_quantity ? ` · ${p.min_quantity}+` : ""}
                </span>
              </span>
              <span className="num shrink-0">{rupees(p.price)}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
