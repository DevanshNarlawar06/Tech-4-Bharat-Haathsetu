"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Hand, ScanLine, ShieldCheck, Store } from "lucide-react";

import { ErrorNote, Mark, PassportCover, Seal, Skeleton, T, vars } from "@/components/katha/ui";
import { api, type PublicPassport } from "@/lib/katha/api";
import { BRAND } from "@/lib/brand";
import { type LocalCheck, verifyFragment } from "@/lib/katha/passport";

/* What a buyer sees after scanning the QR on a tag. In this order:
   is it real, who made it, and how. The cryptography is there
   for anyone who asks, folded away at the end. */
export default function PassportView({ productId }: { productId: string }) {
  const [data, setData] = useState<PublicPassport | null>(null);
  const [local, setLocal] = useState<LocalCheck>({ state: "none" });
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return; // count one scan per visit, even in dev double-render
    loaded.current = true;
    const fragment = window.location.hash;
    api
      .passport(productId)
      .then(async (p) => {
        setData(p);
        setLocal(await verifyFragment(fragment, p.public_key_hex));
      })
      .catch(async (e) => {
        // The API is down or the piece is unknown: the signed link can still
        // prove itself, if it carries the fragment.
        const check = await verifyFragment(fragment);
        setLocal(check);
        if (check.state !== "valid") setError(e.message);
      });
  }, [productId]);

  if (error && local.state !== "valid")
    return (
      <Frame>
        <div className="flex flex-col items-center py-12 text-center">
          <Seal ok={false} label="Not verified" />
          <h1 className="mt-6 text-[2rem]">We could not check this passport</h1>
          <p className="mt-2 max-w-sm text-[var(--muted)]">
            The link may be wrong, or our server could not be reached. Ask the seller to show you the passport again.
          </p>
          <div className="mt-5 w-full max-w-sm text-left">
            <ErrorNote message={error} />
          </div>
        </div>
      </Frame>
    );

  if (!data && local.state !== "valid")
    return (
      <Frame>
        <div className="flex flex-col items-center gap-4 py-10">
          <Skeleton className="h-32 w-32 rounded-full" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-72 w-full" />
        </div>
      </Frame>
    );

  // Offline proof only: the signed fragment, no server.
  const offline = !data && local.state === "valid" ? local.payload : null;
  const ok = data ? data.verified && local.state !== "invalid" : true;
  const p = data?.product;
  const maker = data?.maker_name ?? (offline?.maker as string) ?? "the maker";
  const first = maker.split(" ")[0];
  const village = data?.village ?? (offline?.vill as string | undefined);
  const place = [...new Set([village, (offline?.dist as string | undefined) ?? data?.district, data?.state_code])].filter(Boolean).join(", ");
  const hours = data?.hours_of_work ?? (offline?.hours as number | undefined);
  const title = p?.title_en || p?.title_hi || (offline?.title as string) || "Handmade piece";
  const craft = data?.craft || (offline?.mat as string | undefined) || p?.material;
  const issued = data?.issued_at ?? (offline?.iat as string | undefined);

  return (
    <Frame glow>
      {/* Verdict */}
      <section className="flex flex-col items-center pt-4 text-center">
        <Seal ok={ok} size={148} label={ok ? "Origin verified" : "Not verified"} />
        <p
          className={`kh-rise mt-6 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${
            ok ? "bg-[var(--sage-soft)] text-[var(--sage)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"
          }`}
          style={vars({ "--i": 8 })}
        >
          <ShieldCheck size={16} /> <T k={ok ? "असली · Verified handmade" : "जाँच विफल · Not verified"} />
        </p>
        <h1 className="kh-rise mt-4 text-[2.3rem] leading-[1.08]" style={vars({ "--i": 9 })}>
          Made by hand by {maker}
          {village ? <span className="text-[var(--clay)]"> in {village}</span> : null}.
        </h1>
        {!ok && (
          <p className="kh-rise mt-4 rounded-[20px] bg-[var(--danger-soft)] p-4 text-[var(--danger)]" style={vars({ "--i": 10 })}>
            This record does not match its signature. It may have been changed or copied. Ask the seller before you buy.
          </p>
        )}
      </section>

      {/* The piece */}
      {p?.image_url && (
        <div className="kh-rise mt-8 aspect-[4/3] w-full overflow-hidden rounded-[30px] shadow-[var(--shadow-lg)]" style={vars({ "--i": 10 })}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_url} alt={title} className="h-full w-full object-cover" />
        </div>
      )}

      {/* The passport itself */}
      <section className="kh-rise mt-6" style={vars({ "--i": 11 })}>
        <PassportCover id={productId} title={title} maker={maker} place={place} hours={hours} craft={craft} issued={issued} ok={ok}>
          {data?.beneficiary_verified && (
            <p className="flex items-center gap-2 text-sm">
              <ShieldCheck size={16} /> Registered artisan, checked by a programme officer
            </p>
          )}
        </PassportCover>
      </section>

      {/* Journey */}
      <section className="kh-rise mt-8" style={vars({ "--i": 13 })}>
        <h2 className="mb-4 text-[1.5rem]">Its journey</h2>
        <ol className="relative ml-4 space-y-6 border-l border-dashed border-[var(--line-strong)] pl-7">
          {[
            { icon: Hand, t: `Made by ${maker}`, d: hours ? `${hours} hours of handwork${village ? ` in ${village}` : ""}` : village },
            {
              icon: ShieldCheck,
              t: "Passport signed",
              d: issued ? new Date(issued).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "When it was listed",
            },
            { icon: ScanLine, t: "Checked by you", d: data ? `Scan number ${data.scan_count.toLocaleString("en-IN")}` : "Checked offline from the signed link" },
          ].map((s) => (
            <li key={s.t} className="relative">
              <span className="absolute -left-[46px] grid h-9 w-9 place-items-center rounded-full bg-[var(--ink)] text-[var(--paper)]">
                <s.icon size={16} />
              </span>
              <p className="font-semibold">{s.t}</p>
              {s.d && <p className="text-sm text-[var(--muted)]">{s.d}</p>}
            </li>
          ))}
        </ol>
      </section>

      {data?.maker_slug && (
        <Link href={`/m/${data.maker_slug}?item=${productId}&c=passport`} className="kh-btn kh-btn-primary kh-btn-lg mt-10 w-full">
          <Store size={20} /> More from {first}
        </Link>
      )}

      {/* How we know */}
      <details className="group mt-6">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-[20px] bg-[var(--surface)] px-5 py-4 font-semibold shadow-[var(--shadow)]">
          How do we know it is real?
          <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-2 space-y-2 rounded-[20px] bg-[var(--surface)] p-5 text-sm text-[var(--muted)]">
          <p>
            When this piece was listed, {BRAND.name} signed a short record of it (maker, village, hours, craft) with a private key. Anyone can
            check that signature with the public key; changing one letter breaks it.
          </p>
          <p>
            <b className="text-[var(--ink)]">Server check:</b> {data ? (data.verified ? "passed" : "failed") : "not reached"}.{" "}
            <b className="text-[var(--ink)]">Your browser’s own check:</b>{" "}
            {local.state === "valid"
              ? `passed${local.keySource === "server" ? " (key supplied by the server)" : " (with the pinned key)"}`
              : local.state === "invalid"
                ? "failed"
                : local.state === "unsupported"
                  ? "not supported in this browser"
                  : "no signed link (opened without scanning the QR)"}
            .
          </p>
          {data?.public_key_hex && <p className="break-all font-mono text-xs">Public key: {data.public_key_hex}</p>}
          {issued && <p>Signed {new Date(issued).toISOString()}</p>}
        </div>
      </details>
    </Frame>
  );
}

function Frame({ children, glow = false }: { children: React.ReactNode; glow?: boolean }) {
  return (
    <div className="kh-page relative min-h-dvh overflow-x-clip">
      {glow && (
        <div aria-hidden className="kh-glow-wrap kh-grain pointer-events-none absolute inset-x-0 top-0 h-[520px] overflow-hidden">
          <div className="kh-glow kh-breathe" style={{ height: 460 }} />
        </div>
      )}
      <div className="relative mx-auto max-w-[560px] px-5 pb-16 pt-5">
        <header className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2" aria-label={`${BRAND.name} home`}>
            <Mark size={28} />
            <span className="display text-lg">{BRAND.name.toLowerCase()}</span>
          </Link>
          <span className="eyebrow">Craft Passport</span>
        </header>
        {children}
        <footer className="mt-14 text-center text-sm text-[var(--muted)]">
          <Mark size={26} bare />
          <p className="mt-2">
            {BRAND.name} · {BRAND.tagline}
          </p>
        </footer>
      </div>
    </div>
  );
}
