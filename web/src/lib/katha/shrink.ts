/* Phone clips are often 4K, which is too much for the small server that cuts
   the reel. They are shrunk here, on her phone, to 720p at 30 fps before they
   are sent. The clip as filmed goes to storage separately. */

/** The clip made small, or the file itself when this browser cannot shrink it. */
export async function shrinkVideo(file: File): Promise<File> {
  if (!file.type.startsWith("video/")) return file;
  try {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return file;
    const width = await track.getDisplayWidth();
    const height = await track.getDisplayHeight();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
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
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer || buffer.byteLength >= file.size) return file;
    return new File([buffer], file.name.replace(/\.\w+$/, "") + ".mp4", { type: "video/mp4" });
  } catch {
    return file;
  }
}
