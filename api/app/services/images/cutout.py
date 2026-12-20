"""The studio photo with no paid model.

Gemini's image models allow zero requests on the free tier, so the generative
studio (generate.py) only runs on a billed key. This is what every other key
gets: a small segmentation model bundled with the app (models/README.md).

A cutout is right for a vase and wrong for a shawl: on flat cloth the model
cuts the printed elephant out of the fabric. So only a photo of a standalone
object is cut out, and only when the mask looks sure. Everything else keeps
its whole frame and gets its light and colour tidied. Never ship a damaged
picture of her work to look clever.
"""

from __future__ import annotations

import io
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

from app.core.errors import ProviderUnavailableError
from app.core.heavy import HEAVY
from app.core.logging import get_logger

log = get_logger(__name__)

MODEL = Path(__file__).parent / "models" / "u2netp.onnx"
MAX_SIDE = 1600
API_ROOT = Path(__file__).resolve().parents[3]
BUSY_WAIT = 20  # seconds; a reel render takes minutes, so give up and just tidy


def normalise(data: bytes, max_side: int = MAX_SIDE) -> bytes:
    """Upright, at most `max_side`, JPEG. Phone photos arrive sideways and huge."""
    from PIL import Image, ImageOps

    try:
        img = Image.open(io.BytesIO(data))
        img.draft("RGB", (max_side * 2, max_side * 2))  # decode big JPEGs small
        img = ImageOps.exif_transpose(img)
        if img.mode in ("RGBA", "LA", "P"):
            rgba = img.convert("RGBA")
            img = Image.new("RGB", rgba.size, "white")
            img.paste(rgba, mask=rgba.split()[3])
        img = img.convert("RGB")
        img.thumbnail((max_side, max_side), Image.LANCZOS)
    except Exception as exc:  # noqa: BLE001 - Pillow raises many types
        raise ProviderUnavailableError("This photo could not be read. Try another one.") from exc
    return _jpeg(img)


def _jpeg(img) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=88, optimize=True)
    return out.getvalue()


def gentle_balance(img, limit: float = 0.06):
    """Grey-world white balance, held to a few percent.

    Unlimited, it assumes the average of a photo is grey and drains the colour
    from an all-purple bandhani. Held, it only takes the edge off a bulb's cast.
    """
    from PIL import Image, ImageStat

    means = ImageStat.Stat(img).mean
    grey = sum(means) / 3
    bands = []
    for band, mean in zip(img.split(), means, strict=True):
        gain = min(1 + limit, max(1 - limit, grey / max(mean, 1)))
        bands.append(band.point([min(255, round(v * gain)) for v in range(256)]))
    return Image.merge("RGB", bands)


def tidy(data: bytes) -> bytes:
    """The whole photo, better lit. Nothing cropped, nothing removed."""
    from PIL import Image, ImageEnhance, ImageOps, ImageStat

    img = gentle_balance(Image.open(io.BytesIO(normalise(data))))
    # Half way to full contrast: all the way burns out the white dots in bandhani.
    img = Image.blend(img, ImageOps.autocontrast(img, cutoff=0.5, preserve_tone=True), 0.5)
    light = ImageStat.Stat(img.convert("L")).mean[0]
    if light < 115:
        img = ImageEnhance.Brightness(img).enhance(min(1.25, 115 / max(light, 1)))
    return _jpeg(ImageEnhance.Sharpness(img).enhance(1.15))


@lru_cache(maxsize=1)
def _session():
    try:
        import onnxruntime as ort
    except ImportError as exc:
        raise ProviderUnavailableError("onnxruntime is not installed") from exc
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.enable_cpu_mem_arena = False  # give the memory back between photos
    return ort.InferenceSession(str(MODEL), options, providers=["CPUExecutionProvider"])


def _mask(img):
    import numpy as np
    from PIL import Image

    a = np.asarray(img.resize((320, 320), Image.LANCZOS), np.float32)
    a = (a / max(float(a.max()), 1.0) - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    session = _session()
    feed = {session.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)}
    m = session.run(None, feed)[0][0, 0]
    return (m - m.min()) / (float(m.max() - m.min()) + 1e-6)


def _drop_scraps(m):
    """Remove bits of background the model left behind, far smaller than the piece."""
    import numpy as np
    from PIL import Image, ImageDraw

    labels = Image.fromarray(((m > 0.3) * 255).astype("uint8"))
    blobs = []
    while len(blobs) < 60:
        left = np.argwhere(np.asarray(labels) == 255)
        if not len(left):
            break
        y, x = left[0]
        ImageDraw.floodfill(labels, (int(x), int(y)), 128)
        blob = np.asarray(labels) == 128
        blobs.append(blob)
        labels.paste(0, mask=Image.fromarray((blob * 255).astype("uint8")))
    if len(blobs) < 2:
        return m
    biggest = max(int(b.sum()) for b in blobs)
    out = m.copy()
    for blob in blobs:
        if blob.sum() < 0.05 * biggest:
            out[blob] = 0
    return out


def mask_is_sure(m) -> bool:
    """One clear object, most of it in frame."""
    solid = m > 0.5
    unsure = float(((m > 0.2) & (m < 0.8)).mean())
    edges = [solid[0], solid[-1], solid[:, 0], solid[:, -1]]
    cut_off = sum(float(edge.mean()) > 0.25 for edge in edges)
    return 0.08 <= float(solid.mean()) <= 0.85 and unsure <= 0.08 and cut_off <= 1


def _second_look(img):
    """A mask for a photo the first look was unsure about, or None.

    The model reads a photo differently when it is turned over: a steel watch
    strap on newspaper was invisible one way up and plain the other way. So it
    looks three more times. In each look only what it is nearly certain of
    counts, which leaves out the grey half-guesses (the newspaper). The fullest
    look wins, but only if it holds everything the other looks were certain of,
    so a watch never loses its strap.
    """
    import numpy as np
    from PIL import Image, ImageFilter, ImageOps

    looks = (
        _mask(img),
        _mask(ImageOps.flip(img))[::-1],
        _mask(ImageOps.mirror(img))[:, ::-1],
        _mask(img.rotate(180))[::-1, ::-1],
    )
    certain = [_drop_scraps(np.where(m > 0.9, 1.0, 0.0)) > 0.5 for m in looks]
    best = max(range(len(looks)), key=lambda i: int(certain[i].sum()))
    core = certain[best]
    if any(float((c & ~core).sum()) > 0.1 * max(float(c.sum()), 1) for c in certain):
        return None
    # Grow back the soft edge that the high bar shaved off, and nothing more.
    near = Image.fromarray((core * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5))
    return np.where(np.asarray(near) > 0, looks[best], 0.0)


def cut_out(data: bytes) -> bytes | None:
    """The object on the warm studio ground with soft shadows, or None when unsure."""
    from PIL import Image

    from app.services.images.enhance import compose_on_canvas

    img = Image.open(io.BytesIO(normalise(data)))
    m = _mask(img)
    if not mask_is_sure(m):
        m = _second_look(img)
        if m is None or not mask_is_sure(m):
            return None
    # Steepen the edge a little: the mask is 320 px and scales up soft.
    m = _drop_scraps(m)
    alpha = ((m - 0.25) / 0.5).clip(0, 1) * 255
    big = Image.fromarray(alpha.astype("uint8")).resize(img.size, Image.BICUBIC)
    big = big.point([0 if v < 10 else v for v in range(256)])
    cut = gentle_balance(img).convert("RGBA")
    cut.putalpha(big)
    buffer = io.BytesIO()
    cut.save(buffer, "PNG")
    return compose_on_canvas(buffer.getvalue())


def _cut_out_apart(data: bytes) -> bytes | None:
    """`cut_out` in its own process.

    The model and what it allocates are about 150 MB, and a long-lived server
    never gets that back. A process that exits returns all of it.
    """
    if not HEAVY.acquire(timeout=BUSY_WAIT):
        log.warning("cutout_skipped_server_busy")
        return None
    try:
        with tempfile.TemporaryDirectory(prefix="cutout-") as tmp:
            source, result = Path(tmp) / "in", Path(tmp) / "out"
            source.write_bytes(data)
            subprocess.run(
                [sys.executable, "-m", "app.services.images.cutout", str(source), str(result)],
                cwd=API_ROOT,
                check=True,
                capture_output=True,
                timeout=120,
            )
            return result.read_bytes() if result.exists() else None
    finally:
        HEAVY.release()


def studio(data: bytes, standalone: bool) -> tuple[bytes, str]:
    """(jpeg, "cutout" | "tidied"). `standalone`: one object, not flat cloth."""
    if standalone:
        try:
            done = _cut_out_apart(data)
            if done is not None:
                return done, "cutout"
        except Exception as exc:  # noqa: BLE001 - tidying is always available
            log.warning("cutout_failed", error=str(exc)[:200])
    return tidy(data), "tidied"


if __name__ == "__main__":
    finished = cut_out(Path(sys.argv[1]).read_bytes())
    if finished is not None:
        Path(sys.argv[2]).write_bytes(finished)
