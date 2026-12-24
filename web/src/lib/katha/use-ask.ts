"use client";

/**
 * A question that asks itself.
 *
 * When the screen opens the question is read aloud, and when it ends the mic
 * opens, so she only has to answer. Everything can still be done by hand:
 * Listen reads it again, the mic button skips the reading or ends the answer,
 * and `drop` stops both without sending anything.
 *
 * The mic never stays open on its own: with nobody speaking it closes after
 * QUIET_MS, and no answer runs past MAX_MS.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { type Recorder, startRecording } from "@/lib/katha/audio";
import { onHold, pageHeld } from "@/lib/katha/page-voice";
import { useReadAloud } from "@/lib/katha/speech";

const QUIET_MS = 15_000;
const MAX_MS = 120_000;
/** How long to wait for the question in her language before reading what is on screen. */
const TRANSLATION_MS = 2500;

/** She said no to the microphone: do not ask again on every question, only when she taps. */
let refused = false;

export function useAsk({
  text,
  lang,
  ready = true,
  answered,
  helper = false,
  onAnswer,
  onMicError,
  onCantRead,
}: {
  text: string;
  lang: string;
  /** False while `text` is still waiting for its translation. */
  ready?: boolean;
  /** Already answered, or busy: read the question, but leave the mic closed. */
  answered: boolean;
  /** This is Setu asking, over the screen: the screen's own questions wait. */
  helper?: boolean;
  onAnswer: (r: Recorder) => void;
  onMicError: () => void;
  onCantRead: () => void;
}) {
  const { read, stop: hush } = useReadAloud(onCantRead);
  /** The line being read, so the right Listen button shows Stop. */
  const [saying, setSaying] = useState<string | null>(null);
  const [rec, setRec] = useState<Recorder | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const alive = useRef(false);
  // Every new action takes a turn; whatever was still waiting sees it lost its own.
  const turn = useRef(0);
  const latest = useRef({ text, answered, onAnswer, onMicError });
  useEffect(() => {
    latest.current = { text, answered, onAnswer, onMicError };
  });

  /** Stop reading and close the mic. Nothing is sent. */
  const drop = useCallback(() => {
    turn.current++;
    hush();
    recorder.current?.cancel();
    recorder.current = null;
    setSaying(null);
    setRec(null);
  }, [hush]);

  const openMic = useCallback(async () => {
    if (!helper && pageHeld()) return;
    drop();
    const mine = turn.current;
    try {
      const r = await startRecording();
      refused = false;
      // She moved on while the phone was asking for permission.
      if (mine !== turn.current) return r.cancel();
      recorder.current = r;
      setRec(r);
    } catch {
      refused = true;
      if (mine === turn.current) latest.current.onMicError();
    }
  }, [drop, helper]);

  /** The answer is finished: hand it over. Silence is not an answer. */
  const finish = useCallback(() => {
    const r = recorder.current;
    if (!r) return;
    if (r.quiet()) return drop();
    recorder.current = null;
    setRec(null);
    latest.current.onAnswer(r);
  }, [drop]);

  /** Read a line, then open the mic. `reply`: open it even if the box has an answer. */
  const ask = useCallback(
    async (line: string, reply = false) => {
      if (!alive.current || (!helper && pageHeld())) return;
      drop();
      const mine = turn.current;
      setSaying(line);
      const how = await read(line, lang);
      if (mine !== turn.current) return;
      setSaying(null);
      // Stopped by her, or the browser allows no sound before the first tap.
      if (how === "stopped" || how === "blocked") return;
      if (refused || document.hidden || (latest.current.answered && !reply)) return;
      openMic();
    },
    [drop, read, lang, openMic, helper],
  );

  useEffect(() => (helper ? undefined : onHold(drop)), [helper, drop]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      drop();
    };
  }, [drop]);

  // Ask on arrival, and again if she changes the language.
  useEffect(() => {
    const go = () => {
      if (!recorder.current) ask(latest.current.text);
    };
    const t = setTimeout(go, ready ? 0 : TRANSLATION_MS);
    return () => clearTimeout(t);
  }, [ask, ready]);

  useEffect(() => {
    if (!rec) return;
    const opened = Date.now();
    const t = setInterval(() => {
      const open = Date.now() - opened;
      if (open > QUIET_MS && rec.quiet()) drop();
      else if (open > MAX_MS) finish();
    }, 500);
    return () => clearInterval(t);
  }, [rec, drop, finish]);

  return { saying, rec, ask, openMic, finish, drop };
}
