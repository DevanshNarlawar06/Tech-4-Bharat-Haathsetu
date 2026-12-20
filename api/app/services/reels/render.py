"""ffmpeg renderer for making-of reels. See the package docstring for the idea."""

from __future__ import annotations

import json
import random
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from PIL import ImageFont

from app.core.config import settings
from app.core.heavy import HEAVY
from app.core.logging import get_logger

log = get_logger(__name__)

W, H, FPS = 720, 1280, 30
SAFE_X = 56  # keep captions this far from the left and right edges
FADE = 0.2  # each shot dips in and out; a cross-fade needs two shots in memory
END_SECONDS = 3.2
MAX_BYTES = 4 * 1024 * 1024
NEEL, KHADI, HALDI = "0x1F2E6B", "0xF6F1E6", "0xE2A019"
HERE = Path(__file__).parent
BADGE = HERE / "badge.png"  # "Made with HaatSetu", on every frame
BADGE_Y = 48
# CC0 instrumentals, levelled to -16 LUFS; see music/CREDITS.md.
TRACKS = sorted((HERE / "music").glob("*.mp3"))
MUSIC_UNDER_VOICE_DB = -20


class ReelError(Exception):
    """Could not render. The message is safe to show the artisan."""


FAILED_CLIPS = "The reel could not be made from these clips. Try filming again."
# Few threads: the server has 512 MB, and ffmpeg's
# memory grows with every frame thread and every full-size input it holds.
LEAN = ["-threads", "1"]  # before an input: how many threads decode it
ENCODE = ["-threads", "2", "-pix_fmt", "yuv420p"]


# Every shot is written with the same settings, so they can be joined by copying.
SHOT = ["-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", *ENCODE]


# The second try, for when the normal render fails: a smaller picture and the
# cheapest encoder settings, which need much less memory.
SHOT_LITE = ["-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28"]
SHOT_LITE += ["-threads", "1", "-pix_fmt", "yuv420p"]
LITE_SIZE = "540:960"


def _finish(graph: str, lite: bool) -> tuple[str, str]:
    """The filter graph and the label to encode: [v], or a smaller copy of it."""
    return (f"{graph};[v]scale={LITE_SIZE}[out]", "[out]") if lite else (graph, "[v]")


def _dips(length: float, *, start_dip: bool, end_dip: bool = True) -> str:
    out = f",fade=t=in:st=0:d={FADE}" if start_dip else ""
    if end_dip:
        out += f",fade=t=out:st={round(length - FADE, 3)}:d={FADE}"
    return out


def _run(args: list[str]) -> None:
    try:
        subprocess.run(args, check=True, capture_output=True, timeout=600)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as exc:
        err = (getattr(exc, "stderr", b"") or b"").decode(errors="ignore")
        log.error(
            "reel_render_failed",
            code=getattr(exc, "returncode", None),
            error=err[-600:] or str(exc),
        )
        raise ReelError(FAILED_CLIPS) from exc


@dataclass
class Segment:
    data: bytes | Path  # a Path is moved into the render folder, never read into memory
    is_video: bool
    seconds: float
    caption: str = ""


@dataclass
class Rendered:
    video: bytes
    poster: bytes
    seconds: float


def available() -> bool:
    return shutil.which(settings.FFMPEG_BIN) is not None


def _ffprobe() -> str:
    probe = Path(shutil.which(settings.FFMPEG_BIN) or "ffmpeg").with_name(
        "ffprobe.exe"
        if settings.FFMPEG_BIN.endswith(".exe") or shutil.which("ffprobe.exe")
        else "ffprobe"
    )
    return str(probe) if probe.exists() else (shutil.which("ffprobe") or "ffprobe")


def probe(path: Path) -> tuple[float, bool]:
    """(duration seconds, has audio) for a clip."""
    try:
        out = subprocess.run(
            [
                _ffprobe(),
                "-v",
                "error",
                "-show_entries",
                "format=duration:stream=codec_type",
                "-of",
                "json",
                str(path),
            ],
            check=True,
            capture_output=True,
            timeout=30,
        ).stdout
        info = json.loads(out or b"{}")
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        raise ReelError("One of the clips could not be read. Please film it again.") from exc
    duration = float((info.get("format") or {}).get("duration") or 0)
    has_audio = any(s.get("codec_type") == "audio" for s in info.get("streams", []))
    return duration, has_audio


def _esc(value: str) -> str:
    return value.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


FONT_FALLBACKS = (
    "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf",
    "C:/Windows/Fonts/Nirmala.ttc",
    "/System/Library/Fonts/Supplemental/DevanagariMT.ttc",
)


def _font() -> str | None:
    """The configured font, else the first Devanagari font this machine has."""
    for candidate in (settings.REEL_FONT_PATH, *FONT_FALLBACKS):
        if candidate and Path(candidate).exists():
            return candidate
    return None


# Each Noto Sans file holds one script, and the Devanagari one has no English
# letters: drawn with it, an English caption is a row of empty boxes.
NOTO = Path("/usr/share/fonts/truetype/noto")
SCRIPTS = {
    0x0900: "Devanagari",
    0x0980: "Bengali",
    0x0A00: "Gurmukhi",
    0x0A80: "Gujarati",
    0x0B00: "Oriya",
    0x0B80: "Tamil",
    0x0C00: "Telugu",
    0x0C80: "Kannada",
    0x0D00: "Malayalam",
}


def _font_for(text: str, default: str, weight: str = "Regular") -> str:
    """The Noto font for the script of this line, else the one font we have."""
    script = next((SCRIPTS[ord(c) & ~0x7F] for c in text if ord(c) & ~0x7F in SCRIPTS), "")
    face = NOTO / f"NotoSans{script}-{weight}.ttf"
    return str(face) if face.exists() else default


def _fit(text: str, font: str, size: int, lines: int = 2) -> tuple[list[str], int]:
    """Wrap a caption so it stays inside the frame, shrinking it only if it
    would still need more than `lines` lines."""
    room = W - 2 * SAFE_X
    words = text.split()
    while True:
        face = ImageFont.truetype(font, size)
        rows: list[str] = []
        for word in words:
            longer = f"{rows[-1]} {word}" if rows else word
            if rows and face.getlength(longer) <= room:
                rows[-1] = longer
            else:
                rows.append(word)
        fits = len(rows) <= lines and all(face.getlength(r) <= room for r in rows)
        if fits or size <= 30:
            return rows, size
        size -= 2


def _caption(
    textfile: Path,
    font: str,
    size: int,
    y: str,
    color: str = "white",
    box: bool = True,
    fade_at: float = 0.25,
) -> str:
    parts = [
        f"fontfile='{_esc(font)}'",
        f"textfile='{_esc(str(textfile))}'",
        f"fontsize={size}",
        f"fontcolor={color}",
        "x=(w-text_w)/2",
        f"y={y}",
        # Fade the caption in instead of slamming it on with the cut.
        f"alpha='if(lt(t,{fade_at}),0,if(lt(t,{fade_at + 0.4}),(t-{fade_at})/0.4,1))'",
    ]
    if box:
        parts += ["box=1", "boxcolor=0x1B1A17@0.55", "boxborderw=22"]
    return "drawtext=" + ":".join(parts)


def _title(d: Path, font: str, kicker: str, headline: str) -> str:
    """The big opening words: a small line, then the thing itself, rising in."""
    out, y = "", 170
    for n, (text, size, color, most) in enumerate(((kicker, 44, HALDI, 1), (headline, 80, "white", 2))):
        if not text.strip():
            continue
        face = _font_for(text, font, "Bold")
        rows, size = _fit(text, face, size, most)
        for r, row in enumerate(rows[:most]):
            tf = d / f"title{n}-{r}.txt"
            tf.write_text(row, encoding="utf-8")
            start = 0.2 + n * 0.25
            out += (
                f",drawtext=fontfile='{_esc(face)}':textfile='{_esc(str(tf))}':fontsize={size}"
                f":fontcolor={color}:x=(w-text_w)/2"
                f":y='{y}+30*(1-min(1,max(0,(t-{start})/0.4)))'"
                f":alpha='min(1,max(0,(t-{start})/0.4))'"
                ":borderw=3:bordercolor=black@0.45:shadowx=0:shadowy=4:shadowcolor=black@0.4"
            )
            y += round(size * 1.3)
    return out


def _badged(chain: str, index: int) -> str:
    return f"{chain}[pre];[pre][{index}:v]overlay=(W-w)/2:{BADGE_Y},format=yuv420p[v]"


def window(clip_seconds: float, wanted: float) -> tuple[float, float]:
    """Pick the stretch of a clip to use: skip the shaky first moment, and the
    last half second when she reaches for the button."""
    if clip_seconds <= wanted + 0.6:
        start = min(0.3, max(clip_seconds - wanted, 0))
        return start, max(min(wanted, clip_seconds - start), 1.0)
    usable = clip_seconds - 0.5
    start = min(max(clip_seconds * 0.15, 0.4), usable - wanted)
    return round(start, 2), wanted


def render(segments: list[Segment], **options) -> Rendered:
    with HEAVY:
        return _render(segments, **options)


def _render(
    segments: list[Segment],
    *,
    audio_mode: str = "mix",
    voice: bytes | None = None,
    end_lines: list[str] | None = None,
    qr_png: bytes | None = None,
    title: tuple[str, str] | None = None,
    music: Path | None = None,
    max_seconds: float | None = None,
    lite: bool = False,
) -> Rendered:
    if not available():
        raise ReelError("Reel making is not available on this server right now.")
    if not segments:
        raise ReelError("Film at least two clips to make a reel.")

    max_seconds = float(max_seconds or settings.REEL_MAX_SECONDS)
    keep_clip_sound = audio_mode != "voice"  # "voice" means: drop the video's own sound
    if music is None and TRACKS:
        music = random.choice(TRACKS)
    font = _font()
    if font is None:
        log.warning("reel_font_missing", path=settings.REEL_FONT_PATH)

    with tempfile.TemporaryDirectory(prefix="reel-") as tmp:
        d = Path(tmp)
        base = [settings.FFMPEG_BIN, "-y", "-loglevel", "error", "-filter_complex_threads", "1"]
        videos: list[Path] = []
        sounds: list[Path] = []
        lengths: list[float] = []

        # Fit the shots into the budget left after the end card.
        budget = max_seconds - END_SECONDS
        wanted_total = sum(s.seconds for s in segments)
        scale = min(1.0, budget / wanted_total) if wanted_total else 1.0

        for i, seg in enumerate(segments):
            wanted = max(2.0, seg.seconds * scale)
            if isinstance(seg.data, Path):
                src = seg.data  # already on disk; left there for a second try
            else:
                src = d / f"in{i}"
                src.write_bytes(seg.data)
            if seg.is_video:
                clip_len, has_audio = probe(src)
                start, length = window(clip_len, wanted)
                length = round(length * FPS) / FPS  # whole frames, so picture and sound stay in step
                source = [*LEAN, "-ss", str(start), "-t", str(length), "-i", str(src)]
                chain = (
                    f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                    f"fps={FPS},setsar=1,eq=saturation=1.08:contrast=1.03,format=yuv420p"
                )
            else:
                length, has_audio = round(wanted * FPS) / FPS, False
                source = [*LEAN, "-loop", "1", "-framerate", str(FPS), "-t", str(length)]
                source += ["-i", str(src)]
                chain = (
                    f"[0:v]scale={W * 3 // 2}:{H * 3 // 2}:force_original_aspect_ratio=increase,"
                    f"crop={W * 3 // 2}:{H * 3 // 2},"
                    f"zoompan=z='min(1+0.0018*in,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                    f":d=1:s={W}x{H}:fps={FPS},setsar=1,format=yuv420p"
                )
            # Subtitles belong to a voice. Without one the reel is pictures and music.
            if voice and font and seg.caption.strip():
                # One drawtext per line: centring wrapped text inside a single
                # drawtext needs a newer ffmpeg than some servers have.
                face = _font_for(seg.caption, font)
                rows, size = _fit(seg.caption, face, 50)
                for k, row in enumerate(rows):
                    tf = d / f"cap{i}-{k}.txt"
                    tf.write_text(row, encoding="utf-8")
                    up = 230 + (len(rows) - 1 - k) * (size + 52)
                    chain += "," + _caption(tf, face, size, f"h-th-{up}")
            if i == 0 and font and title:
                chain += _title(d, font, *title)
            chain += f",trim=duration={length},setpts=PTS-STARTPTS"
            chain += _dips(length, start_dip=i > 0)
            # Ambient audio of the clip, or silence of the same length.
            if has_audio:
                sound = (
                    f"[0:a]apad,atrim=duration={length},asetpts=PTS-STARTPTS,aresample=44100,"
                    "aformat=channel_layouts=mono"
                )
            else:
                sound = f"anullsrc=r=44100:cl=mono,atrim=duration={length}"
            # One ffmpeg run per shot, so only one full-size clip is ever open.
            video, wav = d / f"shot{i}.mp4", d / f"shot{i}.wav"
            graph_text, out = _finish(f"{_badged(chain, 1)};{sound}[a]", lite)
            _run(
                [*base, *source, "-i", str(BADGE)]
                + ["-filter_complex", graph_text]
                + ["-map", out, *(SHOT_LITE if lite else SHOT), "-t", str(length), str(video)]
                + ["-map", "[a]", "-c:a", "pcm_s16le", "-t", str(length), str(wav)]
            )
            videos.append(video)
            sounds.append(wav)
            lengths.append(length)

        # End card: colour field, her name and price, and the passport QR.
        n = len(segments)
        source = ["-f", "lavfi", "-t", str(END_SECONDS), "-i", f"color=c={NEEL}:s={W}x{H}:r={FPS}"]
        end_chain = "[0:v]setsar=1,format=yuv420p"
        graph: list[str] = []
        if qr_png:
            qr = d / "qr.png"
            qr.write_bytes(qr_png)
            source += ["-loop", "1", "-framerate", str(FPS), "-t", str(END_SECONDS), "-i", str(qr)]
            graph.append("[1:v]scale=300:300,format=rgba,fade=in:st=0.5:d=0.5:alpha=1[qr]")
        source += ["-i", str(BADGE)]
        if font:
            lines = [ln for ln in (end_lines or []) if ln.strip()][:4]
            y = 210
            for k, line in enumerate(lines):
                is_price = line.strip().startswith("₹")
                # A name or a price is one line. A long title may take two.
                most = 1 if k == 0 or is_price else 2
                face = _font_for(line, font)
                rows, size = _fit(line, face, 64 if k == 0 else (60 if is_price else 40), most)
                for r, row in enumerate(rows[:most]):
                    tf = d / f"end{k}_{r}.txt"
                    tf.write_text(row, encoding="utf-8")
                    end_chain += "," + _caption(
                        tf,
                        face,
                        size,
                        str(y + r * round(size * 1.25)),
                        HALDI if is_price else KHADI,
                        box=False,
                        fade_at=0.1 + k * 0.15,
                    )
                y += 86 + (len(rows[:most]) - 1) * round(size * 1.25)
            if qr_png:
                hindi = any("\u0900" <= ch <= "\u097f" for line in lines for ch in line)
                # Two lines, not one: no single font draws both scripts.
                scans = ["स्कैन करें"] if hindi else []
                scans.append("Scan to meet the maker")
                for k, scan in enumerate(scans):
                    tf = d / f"scan{k}.txt"
                    tf.write_text(scan, encoding="utf-8")
                    face = _font_for(scan, font)
                    end_chain += "," + _caption(
                        tf, face, 32, str(1010 + k * 48), KHADI, box=False, fade_at=0.8
                    )
        graph.append(f"{end_chain}[card]")
        dip = _dips(END_SECONDS, start_dip=True, end_dip=False)
        placed = "[card][qr]overlay=(W-w)/2:640:format=auto," if qr_png else "[card]"
        graph.append(_badged(f"{placed}format=yuv420p{dip}", 2 if qr_png else 1))
        video = d / "end.mp4"
        graph_text, out = _finish(";".join(graph), lite)
        _run(
            [*base, *source, "-filter_complex", graph_text]
            + ["-map", out, *(SHOT_LITE if lite else SHOT), "-t", str(END_SECONDS), str(video)]
        )
        videos.append(video)
        lengths.append(END_SECONDS)
        total = round(sum(lengths), 2)

        # Join: the finished shots are copied end to end, only the sound is mixed.
        video_list, sound_list = d / "videos.txt", d / "sounds.txt"
        video_list.write_text("".join(f"file '{v.name}'\n" for v in videos), encoding="utf-8")
        sound_list.write_text("".join(f"file '{a.name}'\n" for a in sounds), encoding="utf-8")
        args = [*base, "-f", "concat", "-i", str(video_list)]
        af: list[str] = []
        mix: list[str] = []
        mono = "aresample=44100,aformat=channel_layouts=mono"

        def add(source: list[str], filters: str, label: str) -> None:
            index = args.count("-i")
            args.extend(source)
            af.append(f"[{index}:a]{filters},apad,atrim=0:{total}[{label}]")
            mix.append(f"[{label}]")

        if keep_clip_sound:
            level = 0.25 if voice else 1.0
            add(["-f", "concat", "-i", str(sound_list)], f"volume={level}", "amb")
        if music is not None:
            level = MUSIC_UNDER_VOICE_DB if voice else 0
            add(["-stream_loop", "-1", "-i", str(music)], f"{mono},volume={level}dB", "mus")
        if voice:
            vpath = d / "voice"
            vpath.write_bytes(voice)
            add(["-i", str(vpath)], mono, "vox")
        if not mix:
            af.append(f"anullsrc=r=44100:cl=mono,atrim=0:{total}[amb]")
            mix.append("[amb]")
        af.append(
            f"{''.join(mix)}amix=inputs={len(mix)}:duration=longest:normalize=0,"
            f"alimiter=limit=0.95,atrim=0:{total},afade=t=out:st={max(total - 0.8, 0)}:d=0.8[afinal]"
        )

        out_path = d / "reel.mp4"
        args += ["-filter_complex", ";".join(af), "-map", "0:v", "-map", "[afinal]"]
        args += ["-c:v", "copy", "-c:a", "aac", "-b:a", "80k", "-ac", "1"]
        _run([*args, "-movflags", "+faststart", "-t", str(total), str(out_path)])

        data = out_path.read_bytes()
        if len(data) > MAX_BYTES:
            small = d / "small.mp4"
            subprocess.run(
                [
                    settings.FFMPEG_BIN,
                    "-y",
                    "-loglevel",
                    "error",
                    *LEAN,
                    "-i",
                    str(out_path),
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-crf",
                    "33",
                    *ENCODE,
                    "-c:a",
                    "copy",
                    "-movflags",
                    "+faststart",
                    str(small),
                ],
                check=False,
                capture_output=True,
                timeout=300,
            )
            if small.exists() and small.stat().st_size < len(data):
                data = small.read_bytes()

        poster = d / "poster.jpg"
        subprocess.run(
            [
                settings.FFMPEG_BIN,
                "-y",
                "-loglevel",
                "error",
                "-ss",
                str(min(1.2, total / 3)),
                "-i",
                str(out_path),
                "-frames:v",
                "1",
                "-q:v",
                "4",
                str(poster),
            ],
            check=False,
            capture_output=True,
            timeout=60,
        )
        poster_bytes = poster.read_bytes() if poster.exists() else b""
        log.info(
            "reel_rendered",
            seconds=total,
            bytes=len(data),
            shots=n,
            audio=audio_mode,
            voice=bool(voice),
            music=music.stem if music else None,
        )
        return Rendered(video=data, poster=poster_bytes, seconds=total)
