/* Phone clips are often 4K, which is too much for the small server that cuts
   the reel. They are shrunk here, on her phone, to 720p at 30 fps before they
   are sent, and only the few seconds the reel will use are kept: a 20 second 4K
   clip took two minutes to shrink whole. The clip as filmed goes to storage
   separately. */

/** Room the server leaves on each side of the stretch it uses. */
const EDGE_S = 0.3;

/** The stretch of a clip to keep. Mirrors `window` in
 *  api/app/services/reels/render.py, which then picks the same seconds: it
 *  skips the shaky start and the end, where she reaches for the button. */
export function stretch(clip: number, wanted: number): { start: number; end: number } | null {
  if (clip <= wanted + 2 * EDGE_S + 0.5) return null;
  const start = Math.min(Math.max(clip * 0.15, 0.4), clip - 0.5 - wanted);
  return { start: Math.max(start - EDGE_S, 0), end: Math.min(start + wanted + EDGE_S, clip) };
}

/** The clip made small, or the file itself when this browser cannot shrink it. */
export async function shrinkVideo(
  file: File,
  { seconds, onProgress, signal, recorded }: {
    seconds?: number;
    onProgress?: (part: number) => void;
    signal?: AbortSignal;
    /** Filmed inside the app. A browser writes such a file without its length,
     *  and the server needs that, so the new copy is always the one to send. */
    recorded?: boolean;
  } = {},
): Promise<File> {
  if (!file.type.startsWith("video/")) return file;
  try {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return file;
    const width = await track.getDisplayWidth();
    const height = await track.getDisplayHeight();
    const trim = seconds ? stretch(await input.computeDuration(), seconds) : null;
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      ...(trim ? { trim } : {}),
      video: {
        // The short side becomes 720; the other follows the shape.
        ...(Math.min(width, height) > 720 ? (width < height ? { width: 720 } : { height: 720 }) : {}),
        codec: "avc",
        frameRate: 30,
        bitrate: 3_000_000,
        forceTranscode: true,
      },
      audio: { codec: "aac" },
    });
    // Losing her voice or the picture is worse than sending a big file.
    if (!conversion.isValid || conversion.discardedTracks.length) return file;
    if (signal?.aborted) return file;
    signal?.addEventListener("abort", () => void conversion.cancel(), { once: true });
    if (onProgress) conversion.onProgress = onProgress;
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) return file;
    // Already small and light: the first copy is the better one.
    if (!recorded && buffer.byteLength >= file.size && Math.min(width, height) <= 720) return file;
    return new File([buffer], file.name.replace(/\.\w+$/, "") + ".mp4", { type: "video/mp4" });
  } catch (e) {
    if (!signal?.aborted) console.warn("clip not shrunk", file.type, file.size, e);
    return file;
  }
}
