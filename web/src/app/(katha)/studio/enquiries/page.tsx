"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronRight, IndianRupee, Loader2, MapPin, MessageCircle, Send } from "lucide-react";

import { Empty, ErrorNote, One, Sheet, Shell, Skeleton, T, useToast, vars } from "@/components/katha/ui";
import { api, type Enquiry } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";

const INTENTS = [
  { hi: "हाँ, उपलब्ध है", en: "Yes, it is available" },
  { hi: "दाम बताओ", en: "Tell them the price" },
  { hi: "भेजने में 5 दिन", en: "Ships in 5 days" },
  { hi: "और फ़ोटो भेजूँगी", en: "I will send more photos" },
];

export default function Enquiries() {
  const [list, setList] = useState<Enquiry[] | null>(null);
  const [open, setOpen] = useState<Enquiry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .enquiries()
      .then((l) => {
        setList(l);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function openThread(id: string) {
    try {
      setOpen(await api.enquiry(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(load, [load]);

  return (
    <Shell tabs={{ badge: list?.filter((e) => e.status === "new").length }} title={<One hi="सवाल" en="Messages" />} subtitle="Buyers who asked about your work" listen={{ hi: "यहाँ ख़रीदारों के सवाल हैं। किसी सवाल को दबाइए, फिर एक जवाब चुनिए। हम उसे ख़रीदार की भाषा में लिख देंगे।", en: "Questions from buyers are here. Tap a question, then pick an answer. We write it in the buyer's language." }}>
      {error && <ErrorNote message={error} onRetry={load} />}
      {!list && !error && (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      )}
      {list?.length === 0 && (
        <div className="kh-card mt-4">
          <Empty icon={MessageCircle} hi="अभी कोई सवाल नहीं" en="When a buyer asks on your page, it shows here in your language." />
        </div>
      )}
      <div className="mt-2 space-y-3">
        {list?.map((e, i) => (
          <button
            key={e.id}
            onClick={() => openThread(e.id)}
            className="kh-rise kh-card kh-lift flex w-full items-start gap-3 p-4 text-left"
            style={vars({ "--i": i })}
          >
            <span className="display grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--clay-soft)] text-lg text-[var(--clay)]">
              {e.buyer_name.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="font-bold">{e.buyer_name}</span>
                {e.status === "new" && <span className="kh-tag kh-tag-clay"><T k="नया · New" /></span>}
              </span>
              {e.buyer_city && (
                <span className="flex items-center gap-1 text-xs text-[var(--muted)]">
                  <MapPin size={12} /> {e.buyer_city}
                </span>
              )}
              <span className="mt-1 line-clamp-2 block text-[0.98rem]">{e.last_message_translated || e.last_message}</span>
              {e.product_title && <span className="kh-chip mt-2 text-[0.8rem]">{e.product_title}</span>}
            </span>
            <ChevronRight size={18} className="mt-3 shrink-0 text-[var(--muted)]" />
          </button>
        ))}
      </div>
      {open && <Thread enquiry={open} onClose={() => { setOpen(null); load(); }} />}
    </Shell>
  );
}

function Thread({ enquiry, onClose }: { enquiry: Enquiry; onClose: () => void }) {
  const toast = useToast();
  const [intent, setIntent] = useState("");
  const [draft, setDraft] = useState<{ for_buyer: string; for_artisan: string; wa_link?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sale, setSale] = useState("");

  async function makeDraft(text: string) {
    setIntent(text);
    setBusy(true);
    setError(null);
    try {
      setDraft(await api.draftReply(enquiry.id, text));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sent() {
    if (!draft) return;
    try {
      await api.markSent(enquiry.id, draft.for_buyer);
      toast("भेज दिया · Reply recorded");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function sold() {
    if (!enquiry.product_id || !sale) return;
    try {
      await api.recordSale(enquiry.product_id, Number(sale), 1, enquiry.id);
      toast("बधाई हो! · Sale recorded 🎉");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Sheet open onClose={onClose} title={enquiry.buyer_name}>
      <div className="mb-4 space-y-2">
        {enquiry.messages.map((m, i) => (
          <div
            key={i}
            className={`kh-rise max-w-[85%] rounded-2xl px-4 py-2.5 ${
              m.direction === "in" ? "rounded-bl-md border border-[var(--line)] bg-[var(--surface)]" : "ml-auto rounded-br-md bg-[var(--ink)] text-[var(--paper)]"
            }`}
            style={vars({ "--i": i })}
          >
            <p>{m.text_translated || m.text_original}</p>
            {m.text_translated && m.text_translated !== m.text_original && (
              <p className="mt-1 border-t border-current/20 pt-1 text-xs opacity-70">{m.text_original}</p>
            )}
          </div>
        ))}
      </div>

      <p className="mb-2 font-semibold"><T k="क्या कहना है? · What do you want to say?" /></p>
      <div className="mb-2 flex flex-wrap gap-2">
        {INTENTS.map((t) => (
          <button key={t.en} className="kh-chip" aria-pressed={intent === t.en} onClick={() => makeDraft(t.en)}>
            <One hi={t.hi} en={t.en} />
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="kh-input" placeholder="Or say it in your words…" value={intent} onChange={(e) => setIntent(e.target.value)} />
        <button className="kh-btn kh-btn-dark w-[54px] shrink-0 px-0" aria-label="Write reply" disabled={!intent || busy} onClick={() => makeDraft(intent)}>
          {busy ? <Loader2 size={18} className="kh-spin" /> : <Send size={18} />}
        </button>
      </div>

      {draft && (
        <div className="kh-pop kh-card mt-4 space-y-3 p-4" aria-live="polite">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]"><T k="खरीदार को जाएगा · Goes to the buyer" /></p>
            <p className="mt-1 text-[1.02rem]">{draft.for_buyer}</p>
          </div>
          <div className="kh-well p-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]"><T k="मतलब · It means" /></p>
            <p className="mt-1">{draft.for_artisan}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {draft.wa_link ? (
              <a href={draft.wa_link} target="_blank" rel="noreferrer" className="kh-btn kh-btn-primary">
                <MessageCircle size={18} /> WhatsApp
              </a>
            ) : (
              <button className="kh-btn kh-btn-primary" onClick={() => navigator.clipboard.writeText(draft.for_buyer).then(() => toast("कॉपी हो गया · Copied"), () => setError("Could not copy. Long-press the text to copy it."))}>
                Copy
              </button>
            )}
            <button className="kh-btn kh-btn-ghost" onClick={sent}>
              <Check size={18} /> <One hi="भेज दिया" en="I sent it" />
            </button>
          </div>
        </div>
      )}

      {enquiry.product_id && (
        <div className="mt-5 rounded-[20px] bg-[var(--sage-soft)] p-4">
          <p className="mb-2 font-semibold text-[var(--sage)]"><T k="बिक गया? · Sold it?" /></p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <IndianRupee size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input className="kh-input pl-9" inputMode="numeric" placeholder="Amount" value={sale} onChange={(e) => setSale(asciiDigits(e.target.value).replace(/\D/g, ""))} />
            </div>
            <button className="kh-btn kh-btn-dark" disabled={!sale || busy} onClick={sold}>
              <Check size={18} /> Sold
            </button>
          </div>
        </div>
      )}
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
    </Sheet>
  );
}
