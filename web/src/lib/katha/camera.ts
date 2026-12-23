/* The camera inside the app: open it, count down, and film one shot of exactly
   the length the reel needs. Filming at 720p from the start leaves almost
   nothing to shrink or upload. */

export type Facing = "user" | "environment";

/** MP4 first: it is what the reel is made of, and what iPhones record. */
const FORMATS = [
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

/** The picture only. Rejects when there is no camera or she said no to it. */
export async function openCamera(facing: Facing): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("no camera here");
  return navigator.mediaDevices.getUserMedia({
    // Named the way a sensor lies; a phone held upright turns it to 720x1280.
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
  });
}

/** The microphone for one shot. Opened only while filming: an open microphone
 *  makes many phones play the spoken instructions very quietly. Null when
 *  there is none, since a silent clip is still a good one. */
export async function openMic(): Promise<MediaStreamTrack | null> {
  try {
    // The sound of the work is wanted, so nothing is filtered out as noise.
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    });
    return stream.getAudioTracks()[0] ?? null;
  } catch {
    return null;
  }
}

/** A recorder that has written nothing by now never will. */
const START_MS = 2500;

/** Films for `seconds` and stops by itself. Null when it was called off. */
export async function film(
  camera: MediaStream,
  mic: MediaStreamTrack | null,
  seconds: number,
  how: { signal: AbortSignal; onProgress: (part: number) => void },
): Promise<File | null> {
  try {
    return await record(camera, mic, seconds, how);
  } catch (e) {
    // A microphone that is open but silent (a call has it) keeps the recorder
    // from ever starting. The picture matters more.
    if (!mic || how.signal.aborted) throw e;
    how.onProgress(0);
    return record(camera, null, seconds, how);
  }
}

function record(
  camera: MediaStream,
  mic: MediaStreamTrack | null,
  seconds: number,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (part: number) => void },
): Promise<File | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve(null);
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const recorder = new MediaRecorder(new MediaStream([...camera.getVideoTracks(), ...(mic ? [mic] : [])]), {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 5_000_000,
    });
    const chunks: Blob[] = [];
    let ticks: ReturnType<typeof setInterval> | undefined;
    const halt = () => recorder.state !== "inactive" && recorder.stop();
    let failed = false;
    const fail = (why: string) => {
      failed = true;
      clearInterval(ticks);
      clearTimeout(late);
      signal.removeEventListener("abort", halt);
      halt();
      reject(new Error(why));
    };
    const late = setTimeout(() => fail("the recorder did not start"), START_MS);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onerror = () => fail("filming stopped");
    // The clock starts when the camera really does, which can be a moment later.
    recorder.onstart = () => {
      if (failed) return;
      clearTimeout(late);
      const began = performance.now();
      ticks = setInterval(() => {
        const part = (performance.now() - began) / 1000 / seconds;
        onProgress(Math.min(part, 1));
        if (part >= 1) halt();
      }, 100);
    };
    recorder.onstop = () => {
      if (failed) return;
      clearInterval(ticks);
      clearTimeout(late);
      signal.removeEventListener("abort", halt);
      if (signal.aborted) return resolve(null);
      const type = (recorder.mimeType || mimeType || "video/mp4").split(";")[0];
      const file = new File(chunks, `shot.${type.includes("webm") ? "webm" : "mp4"}`, { type });
      if (file.size) resolve(file);
      else reject(new Error("empty recording"));
    };
    signal.addEventListener("abort", halt);
    recorder.start();
  });
}

let sounds: AudioContext | null = null;

/** Wakes the beeper. Call it inside a tap, or a phone keeps it silent. */
export function readyBeeps() {
  try {
    sounds ??= new AudioContext();
    sounds.resume().catch(() => {});
  } catch {
    /* No beeps: the numbers are still on screen. */
  }
}

/** A short beep, the same in every language. */
export function beep(pitch = 660, ms = 130) {
  if (sounds?.state !== "running") return;
  const at = sounds.currentTime;
  const tone = sounds.createOscillator();
  const gain = sounds.createGain();
  tone.frequency.value = pitch;
  gain.gain.setValueAtTime(0.25, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + ms / 1000);
  tone.connect(gain).connect(sounds.destination);
  tone.start(at);
  tone.stop(at + ms / 1000);
}
