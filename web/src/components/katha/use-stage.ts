"use client";

/* How far a person is through onboarding, shared by /onboarding (which walks
   them through it) and /studio (which sends them there until it is done). */
import { useEffect, useSyncExternalStore, useState } from "react";

import { INTRO_KEY } from "@/components/katha/onboarding";
import { hasChosenLang, setLang, subscribeLang } from "@/i18n/client";
import { isLang } from "@/i18n/languages";
import { getSession, subscribeSession } from "@/lib/katha/api";

export type Stage = "language" | "story" | "signin" | "about" | "app";

/** Someone already signed in skips the language and story screens: they have
    used the app before. */
function readStage(): Stage {
  const session = getSession();
  if (session) return session.onboarded === false ? "about" : "app";
  if (!hasChosenLang()) return "language";
  if (!localStorage.getItem(INTRO_KEY)) return "story";
  return "signin";
}

// A language picked, or a sign-in that began or ended, moves her to another step.
function subscribe(fn: () => void) {
  const stops = [subscribeLang(fn), subscribeSession(fn)];
  return () => stops.forEach((stop) => stop());
}

/** The stage, or null on the server: everything here lives in localStorage.
    `refresh` re-reads it after a step is done. */
export function useStage(): { stage: Stage | null; refresh: () => void } {
  const stored = useSyncExternalStore(subscribe, readStage, () => null);
  const [, bump] = useState(0);

  // Arriving from the landing page in a language: take it as her choice.
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get("lang");
    if (isLang(fromLink) && !hasChosenLang()) setLang(fromLink);
  }, []);

  return { stage: stored === null ? null : readStage(), refresh: () => bump((n) => n + 1) };
}
