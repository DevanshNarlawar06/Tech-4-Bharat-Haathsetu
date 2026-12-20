"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2, Pencil, ShieldCheck } from "lucide-react";

import { PriceAdviceCard, type usePriceAdvice } from "@/components/katha/price-advice";
import { ErrorNote, One, T, useToast } from "@/components/katha/ui";
import { api, type Kit, rupees } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";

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

/** Set the price: the slider, the AI's suggestion, and how the floor is worked
 *  out. `step` makes it a step of adding a piece: keeping the price as it is
 *  also counts as an answer, and goes on. */
export function Price({
  kit,
  ai,
  wage,
  step,
  onChange,
  onDone,
}: {
  kit: Kit;
  ai: ReturnType<typeof usePriceAdvice>;
  wage?: number;
  step?: boolean;
  onChange: (k: Kit) => void;
  /** She has decided the price (the step while adding a piece). */
  onDone?: () => void;
}) {
  const p = kit.product!;
  const toast = useToast();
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
      // New hours or costs mean a new price to look at; anything else is her answer.
      if ("hours_of_work" in body) setEditInputs(false);
      else onDone?.();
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
          <input className="kh-input" inputMode="numeric" value={material} onChange={(e) => setMaterial(asciiDigits(e.target.value).replace(/\D/g, ""))} />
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
        disabled={saving || (!step && price === p.price)}
        onClick={() =>
          price === p.price ? onDone?.() : save({ price, ...(reason && price !== advice?.price ? { price_reason: reason } : {}) })
        }
      >
        {saving ? <Loader2 size={18} className="kh-spin" /> : <Check size={18} />} {step ? <T k="यही दाम रखें, आगे बढ़ें · Keep this price and go on" /> : <T k="यह दाम रखें · Keep this price" />}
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
