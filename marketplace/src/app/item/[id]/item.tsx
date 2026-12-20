"use client";

import { ArrowRight, ArrowUpRight, Minus, Plus, Share2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useCatalogue } from "@/components/catalogue";
import { DeliveryCheck } from "@/components/delivery";
import { EmptyState, Photo, PieceCard, placeOf, SaveButton } from "@/components/piece";
import { Stars } from "@/components/stars";
import { useToast } from "@/components/toast";
import { rupees, STUDIO_URL } from "@/lib/brand";
import { actions, useStore } from "@/lib/store";
import { CATEGORIES, type Piece } from "@/lib/types";

export function Item({ id }: { id: string }) {
  const { byId, status } = useCatalogue();
  const piece = byId.get(id);
  if (piece) return <Detail piece={piece} />;
  if (status === "loading")
    return (
      <div className="bz-wrap bz-top grid gap-10 md:grid-cols-2" role="status" aria-label="Loading this piece">
        <div className="kh-shimmer aspect-[4/5]" />
        <div className="space-y-4 pt-6">
          <div className="kh-shimmer h-14" />
          <div className="kh-shimmer h-6 w-1/2" />
          <p className="bz-soft pt-4">Fetching this piece from the studio. The first visit can take a minute.</p>
        </div>
      </div>
    );
  return (
    <div className="bz-wrap bz-top">
      {status === "failed" ? (
        <EmptyState title="The studio is not answering" body="This piece may still be there. Try again in a minute." href="/shop" cta="Back to the shop" />
      ) : (
        <EmptyState title="This piece is gone" body="It was sold or the maker took it down." href="/shop" cta="Back to the shop" />
      )}
    </div>
  );
}

export function Stepper({ qty, max, onChange, label }: { qty: number; max: number; onChange: (n: number) => void; label: string }) {
  const b = "grid h-11 w-11 place-items-center rounded-full hover:bg-black/5 disabled:opacity-30";
  return (
    <div className="inline-flex items-center rounded-full border border-black/15 bg-white p-0.5" role="group" aria-label={label}>
      <button type="button" className={b} aria-label="One less" disabled={qty <= 1} onClick={() => onChange(qty - 1)}>
        <Minus size={17} />
      </button>
      <span className="num w-7 text-center" aria-live="polite">
        {qty}
      </span>
      <button type="button" className={b} aria-label="One more" disabled={qty >= max} onClick={() => onChange(qty + 1)}>
        <Plus size={17} />
      </button>
    </div>
  );
}

function Detail({ piece }: { piece: Piece }) {
  const { pieces } = useCatalogue();
  const router = useRouter();
  const toast = useToast();
  const review = useStore().reviews[piece.id];
  const [shot, setShot] = useState(0);
  const [qty, setQty] = useState(1);
  const sold = piece.stock < 1;
  const m = piece.maker;
  const category = CATEGORIES.find((c) => c.id === piece.category);
  const sameMaker = pieces.filter((p) => p.maker.slug === m.slug && p.id !== piece.id).slice(0, 8);
  const alike = pieces.filter((p) => p.category === piece.category && p.maker.slug !== m.slug).slice(0, 8);

  async function share() {
    const data = { title: piece.title, url: location.href };
    if (navigator.share) return navigator.share(data).catch(() => {});
    try {
      await navigator.clipboard.writeText(data.url);
      toast("Link copied");
    } catch {
      toast("Copy the link from the address bar");
    }
  }

  const facts = [
    ["Craft", piece.craft],
    ["Material", piece.material],
    ["Size", piece.size],
    ["Made in", placeOf(m)],
    ["Handwork", piece.hours ? `${piece.hours} hours` : ""],
    ["Stock", piece.madeToOrder ? "Made to order" : piece.stockUnknown ? "In stock" : sold ? "Sold out" : piece.stock === 1 ? "Only one" : `${piece.stock} ready`],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <div className="bz-wrap bz-top">
      <nav aria-label="Breadcrumb" className="bz-soft mb-5 flex gap-2 text-[0.92rem]">
        <Link href="/shop" className="bz-link py-1">
          Shop
        </Link>
        {category && (
          <>
            <span aria-hidden className="py-1">/</span>
            <Link href={`/shop?c=${category.id}`} className="bz-link py-1">
              {category.label}
            </Link>
          </>
        )}
      </nav>

      <div className="grid gap-x-14 gap-y-8 md:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 md:sticky md:top-24 md:self-start">
          <div className="bz-photo flex max-h-[78dvh] items-center justify-center !rounded-[28px]">
            <Photo src={piece.images[shot] ?? ""} alt={piece.title} eager className="min-h-[300px] !h-auto max-h-[78dvh] !object-contain" />
          </div>
          {piece.images.length > 1 && (
            <div className="mt-3 flex gap-2.5">
              {piece.images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setShot(i)}
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={i === shot}
                  className="bz-photo h-[72px] w-[60px] !rounded-[14px] ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-[var(--ink-film)]"
                >
                  <Photo src={src} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <h1 className="text-[2.7rem] sm:text-[3.5rem]">{piece.title}</h1>
          <p className="mt-3 text-[1.05rem]">
            by{" "}
            <Link href={`/maker/${m.slug}`} className="bz-link font-medium">
              {m.name}
            </Link>
            {placeOf(m) && <span className="bz-soft">, {placeOf(m)}</span>}
          </p>
          <p className="num mt-5 text-[2.1rem]">{rupees(piece.price)}</p>
          <p className="bz-soft text-[0.95rem]">Inclusive of all taxes</p>
          {piece.blurb && <p className="mt-5 max-w-prose whitespace-pre-line text-[1.08rem]">{piece.blurb}</p>}

          {!sold && (
            <div className="mt-6 flex items-center gap-4">
              <Stepper qty={qty} max={piece.stock} onChange={setQty} label="Quantity" />
              {piece.stock === 1 && <span className="text-[var(--clay-deep)]">Only one was made</span>}
            </div>
          )}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            <button type="button" className="kh-btn kh-btn-lg kh-btn-primary" disabled={sold} onClick={() => router.push(`/checkout?buy=${piece.id}&qty=${qty}`)}>
              {sold ? "Sold out" : "Buy now"}
            </button>
            <button
              type="button"
              className="kh-btn kh-btn-lg kh-btn-ghost"
              disabled={sold}
              onClick={() => {
                actions.addToBag(piece.id, qty, piece.stock);
                toast("Added to your bag");
              }}
            >
              Add to bag
            </button>
          </div>
          <div className="mt-2 flex gap-2">
            <SaveButton piece={piece} withLabel className="kh-btn kh-btn-sm hover:bg-black/5 aria-pressed:text-[var(--clay)]" />
            <button type="button" className="kh-btn kh-btn-sm hover:bg-black/5" onClick={share}>
              <Share2 size={18} /> Share
            </button>
          </div>
          {!sold && <DeliveryCheck lines={[{ piece, qty }]} promises className="mt-6" />}

          <dl className="mt-8">
            {facts.map(([k, v]) => (
              <div key={k} className="lp-rule grid grid-cols-[110px_1fr] gap-4 py-3.5">
                <dt className="bz-soft">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          {piece.hasPassport && (
            <a href={`${STUDIO_URL}/p/${piece.id}`} className="kh-passport mt-6 flex items-center justify-between gap-4 p-7">
              <span className="relative">
                <b className="block text-[1.25rem] font-medium text-[#fff7e8]">Craft Passport</b>
                <span className="text-[0.95rem]">Signed proof of who made this piece, and how</span>
              </span>
              <ArrowUpRight className="relative shrink-0" />
            </a>
          )}

          <section className="lp-rule mt-8 pt-6">
            <h2 className="text-[1.7rem]">About {m.name}</h2>
            <p className="bz-soft mt-1">{[m.craft, m.years ? `${m.years} years` : ""].filter(Boolean).join(", ")}</p>
            {m.story && <p className="mt-3 max-w-prose">{m.story}</p>}
            <Link href={`/maker/${m.slug}`} className="mt-3 inline-flex items-center gap-1.5 py-2 font-medium">
              Visit their shop <ArrowRight size={17} />
            </Link>
          </section>

          <section className="lp-rule mt-6 pt-6">
            <h2 className="text-[1.7rem]">Reviews</h2>
            {review ? (
              <div className="mt-3">
                <Stars value={review.stars} />
                {review.text && <p className="mt-2">{review.text}</p>}
                <p className="bz-soft mt-1 text-[0.9rem]">Your review, kept on this device</p>
              </div>
            ) : (
              <p className="bz-soft mt-2">None yet. After you order, you can write one from Your orders.</p>
            )}
          </section>
        </div>
      </div>

      <More title={`More from ${m.name}`} list={sameMaker} />
      <More title="You may also like" list={alike} />
    </div>
  );
}

function More({ title, list }: { title: string; list: Piece[] }) {
  if (!list.length) return null;
  return (
    <section className="pt-20">
      <h2 className="mb-6 text-[2rem] sm:text-[2.5rem]">{title}</h2>
      <div className="bz-rail">
        {list.map((p) => (
          <PieceCard key={p.id} piece={p} />
        ))}
      </div>
    </section>
  );
}
