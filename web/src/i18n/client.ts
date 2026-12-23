"use client";

/**
 * The language a person picked, and live translation of the app's labels.
 *
 * The app's screens are written in Hindi and English. For any other language
 * the English line is sent to the API (Bhashini, or Gemini as a fallback) in
 * one batch per screen, and every answer is kept in localStorage, so each
 * label costs a network call once per phone.
 */
import { useSyncExternalStore } from "react";

import { resolveApiBase } from "@/lib/api-base";

import { isLang, isRtl, type LangCode } from "./languages";

const LANG_KEY = "hs.lang";
const CACHE_PREFIX = "hs.tx.";
const DEFAULT_LANG: LangCode = "hi";

/* ---------- The chosen language ---------- */

const langListeners = new Set<() => void>();

function readLang(): LangCode {
  if (typeof window === "undefined") return DEFAULT_LANG;
  const v = localStorage.getItem(LANG_KEY);
  return isLang(v) ? v : DEFAULT_LANG;
}

/** True once the person has picked a language on this phone. */
export function hasChosenLang(): boolean {
  return typeof window !== "undefined" && isLang(localStorage.getItem(LANG_KEY));
}

export function setLang(code: LangCode) {
  localStorage.setItem(LANG_KEY, code);
  document.cookie = `hs_lang=${code}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = code;
  document.documentElement.dir = isRtl(code) ? "rtl" : "ltr";
  langListeners.forEach((fn) => fn());
}

export function subscribeLang(fn: () => void) {
  langListeners.add(fn);
  const onStorage = (e: StorageEvent) => e.key === LANG_KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    langListeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLang(): LangCode {
  return useSyncExternalStore(subscribeLang, readLang, () => DEFAULT_LANG);
}

/* ---------- Translations ---------- */

type Table = Record<string, string>;
const tables = new Map<string, Table>();
const queued = new Map<string, Set<string>>();
const inFlight = new Set<string>();
/* Lines the server could not translate, and when to ask again. Without the
   wait, every redraw asks again at once and one open phone uses up the day's
   free translation allowance. */
const RETRY_MS = 5 * 60 * 1000;
const askAgainAt = new Map<string, number>();
const txListeners = new Set<() => void>();
let version = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function table(lang: string): Table {
  let t = tables.get(lang);
  if (!t) {
    try {
      t = JSON.parse(localStorage.getItem(CACHE_PREFIX + lang) || "{}") as Table;
    } catch {
      t = {};
    }
    tables.set(lang, t);
  }
  return t;
}

function save(lang: string) {
  try {
    localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(table(lang)));
  } catch {
    /* Storage full: the labels still work, they are just fetched again. */
  }
}

function notify() {
  version += 1;
  txListeners.forEach((fn) => fn());
}

/* Lines that ship with the app, already translated: the reel instructions must
   be there even when the translation service has used up its allowance. */
const shipped = new Map<string, Promise<void>>();

function loadShipped(lang: string): Promise<void> {
  let p = shipped.get(lang);
  if (!p) {
    p = import(`./shipped/${lang}.json`)
      .then((m: { default: Table }) => {
        Object.assign(table(lang), m.default);
        notify();
      })
      .catch(() => {
        shipped.delete(lang); // Offline: try again with the next label.
      });
    shipped.set(lang, p);
  }
  return p;
}

async function flush() {
  timer = null;
  const batch = [...queued];
  queued.clear();
  for (const [lang, set] of batch) {
    await loadShipped(lang);
    const known = table(lang);
    const texts = [...set].filter((t) => known[t] === undefined && !inFlight.has(lang + "\u0000" + t));
    // The API takes up to 80 lines a call.
    for (let i = 0; i < texts.length; i += 60) {
      const chunk = texts.slice(i, i + 60);
      chunk.forEach((t) => inFlight.add(lang + "\u0000" + t));
      try {
        const res = await fetch(`${resolveApiBase()}/i18n/translate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: lang, source: "en", texts: chunk }),
        });
        if (!res.ok) continue;
        const out = (await res.json()) as { texts: string[] };
        const t = table(lang);
        let fresh = false;
        chunk.forEach((src, j) => {
          if (!out.texts[j] || out.texts[j] === src) return;
          t[src] = out.texts[j];
          fresh = true;
        });
        if (!fresh) continue;
        save(lang);
        notify();
      } catch {
        /* Offline or the API is down: English stays on screen. */
      } finally {
        chunk.forEach((t) => {
          inFlight.delete(lang + "\u0000" + t);
          if (table(lang)[t] === undefined) askAgainAt.set(lang + "\u0000" + t, Date.now() + RETRY_MS);
        });
      }
    }
  }
}

function want(lang: string, text: string) {
  if (!text || lang === "en" || lang === "hi") return;
  if (table(lang)[text] !== undefined || inFlight.has(lang + "\u0000" + text)) return;
  if ((askAgainAt.get(lang + "\u0000" + text) ?? 0) > Date.now()) return;
  let set = queued.get(lang);
  if (!set) queued.set(lang, (set = new Set()));
  set.add(text);
  if (!timer) timer = setTimeout(flush, 30);
}

function subscribeTx(fn: () => void) {
  txListeners.add(fn);
  return () => txListeners.delete(fn);
}

/**
 * Translate English text into the chosen language. Returns null while the
 * translation is on its way (show the English meanwhile), and for Hindi and
 * English, which the screens already carry.
 */
export function useTranslation(en: string): string | null {
  const lang = useLang();
  useSyncExternalStore(subscribeTx, () => version, () => 0);
  if (lang === "en" || lang === "hi" || typeof window === "undefined") return null;
  const hit = table(lang)[en];
  if (hit === undefined) want(lang, en);
  return hit ?? null;
}

/** The same, as a function: for labels that are picked inside a loop or an event. */
export function useTranslator(): (en: string) => string | null {
  const lang = useLang();
  useSyncExternalStore(subscribeTx, () => version, () => 0);
  return (en) => {
    if (lang === "en" || lang === "hi" || typeof window === "undefined") return null;
    const hit = table(lang)[en];
    if (hit === undefined) want(lang, en);
    return hit ?? null;
  };
}

/** The phone voice for reading a screen aloud in the chosen language. */
export { langInfo } from "./languages";
