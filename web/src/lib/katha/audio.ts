"use client";

import { useEffect, useRef } from "react";

/* Record her voice and hand the API a 16 kHz mono WAV.

   Browsers record WebM/Opus, which Gemini does not take, so the recording is
   decoded and re-encoded here. 16 kHz mono is also what every speech model
   wants and keeps a two-minute note under 4 MB. */

export type Recorder = {
  stop: () => Promise<Blob>;
  cancel: () => void;
  level: () => number; // 0..1, for the live bars
  quiet: () => boolean; // nobody has spoken yet
};

/** What she is told when a recording cannot be read: the browser's own words
 *  ("Decoding failed") mean nothing to her. */
const NOT_CAUGHT = "I couldn't catch that. Tap the microphone and say it again.";

/** Louder than a quiet room (about 0.03), softer than a soft voice. */
const SPOKEN = 0.07;

export async function startRecording(): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const buf = new Uint8Array(analyser.fftSize);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  // One piece, not slices: Safari can write sliced recordings that it then
  // cannot decode.
  recorder.start();

  const level = () => {
    analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
    return Math.min(1, peak / 64);
  };
  // When the meter cannot run, assume she spoke: never throw an answer away.
  ctx.resume().catch(() => {});
  let spoke = false;
  const listen = setInterval(() => {
    if (level() > SPOKEN) spoke = true;
  }, 30);

  const shutdown = () => {
    clearInterval(listen);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  return {
    level,
    quiet: () => ctx.state === "running" && !spoke,
    cancel() {
      if (recorder.state !== "inactive") recorder.stop();
      shutdown();
    },
    stop() {
      return new Promise<Blob>((resolve, reject) => {
        recorder.onstop = async () => {
          shutdown();
          try {
            const raw = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
            if (!raw.size) throw new Error("empty recording");
            resolve(await toWav(raw));
          } catch (e) {
            console.warn("recording unreadable", recorder.mimeType, e);
            reject(new Error(NOT_CAUGHT));
          }
        };
        recorder.stop();
      });
    },
  };
}

export async function toWav(blob: Blob, rate = 16000): Promise<Blob> {
  const decodeCtx = new AudioContext();
  const decoded = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
  decodeCtx.close().catch(() => {});
  const frames = Math.ceil(decoded.duration * rate);
  const offline = new OfflineAudioContext(1, frames, rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const pcm = (await offline.startRendering()).getChannelData(0);

  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  out.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, "data");
  out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}

/** Release the microphone if the screen goes away mid-recording. */
export function useReleaseMic(rec: Recorder | null) {
  const current = useRef(rec);
  useEffect(() => {
    current.current = rec;
  }, [rec]);
  useEffect(() => () => current.current?.cancel(), []);
}
