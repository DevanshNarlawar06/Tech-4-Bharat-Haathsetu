"""Supabase Storage.

Uploads go through the REST API with the service role key rather than the
python client, so this adds no dependency and no import that has to succeed
before the app can boot.

The service role key bypasses row level security by design. It stays on the
server and never reaches the app.
"""

from __future__ import annotations

import mimetypes
from uuid import uuid4

import httpx

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.core.logging import get_logger

log = get_logger(__name__)

UPLOAD_TIMEOUT = 60


def is_configured() -> bool:
    # A key pasted into SUPABASE_URL by mistake must not count: every upload
    # would fail instead of falling back to the database.
    return bool(settings.SUPABASE_URL.startswith("http") and settings.SUPABASE_SERVICE_KEY)



def _auth_headers() -> dict[str, str]:
    """Both kinds of Supabase server key work.

    New secret keys (sb_secret_...) are not JWTs and are read from the `apikey`
    header only. Legacy service_role keys are JWTs and also go in Authorization.
    """
    key = settings.SUPABASE_SERVICE_KEY
    headers = {"apikey": key}
    if key.startswith("eyJ"):
        headers["authorization"] = f"Bearer {key}"
    return headers

def public_url(path: str, bucket: str | None = None) -> str:
    bucket = bucket or settings.SUPABASE_BUCKET
    return f"{settings.SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}"


def upload(
    data: bytes,
    path: str,
    content_type: str | None = None,
    bucket: str | None = None,
    upsert: bool = True,
) -> str:
    """Put bytes in the bucket and return the public URL."""
    if not is_configured():
        raise ProviderUnavailableError(
            "SUPABASE_URL and SUPABASE_SERVICE_KEY are not set"
        )

    bucket = bucket or settings.SUPABASE_BUCKET
    content_type = content_type or mimetypes.guess_type(path)[0] or "application/octet-stream"

    try:
        response = httpx.post(
            f"{settings.SUPABASE_URL}/storage/v1/object/{bucket}/{path}",
            content=data,
            headers={
                **_auth_headers(),
                "content-type": content_type,
                # Without this a retry of the same upload fails with a duplicate
                # rather than replacing, which turns a flaky network into a
                # permanent error.
                "x-upsert": "true" if upsert else "false",
            },
            timeout=UPLOAD_TIMEOUT,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        raise ProviderUnavailableError(
            f"Supabase upload failed ({exc.response.status_code}): {exc.response.text[:200]}"
        ) from exc
    except httpx.HTTPError as exc:
        raise ProviderUnavailableError(f"Supabase upload failed: {exc}") from exc

    url = public_url(path, bucket)
    log.info("uploaded", path=path, bytes=len(data))
    return url


def product_image_path(product_id: str, kind: str, extension: str = "png") -> str:
    """Stable layout: products/<product>/<kind>/<uuid>.<ext>.

    A uuid rather than a counter, so two devices uploading at once cannot
    collide on the same key.
    """
    return f"products/{product_id}/{kind}/{uuid4().hex}.{extension}"


def signed_upload_url(path: str, bucket: str | None = None) -> str | None:
    """A one-time URL the browser can PUT a file to, so big files skip this server."""
    if not is_configured():
        return None
    bucket = bucket or settings.SUPABASE_BUCKET
    try:
        response = httpx.post(
            f"{settings.SUPABASE_URL}/storage/v1/object/upload/sign/{bucket}/{path}",
            headers=_auth_headers(),
            timeout=20,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        log.warning("sign_upload_failed", path=path, error=str(exc))
        return None
    signed = response.json().get("url")
    return f"{settings.SUPABASE_URL}/storage/v1{signed}" if signed else None


def fetch(url: str) -> bytes:
    """Read an image back out, for enhancing something already stored."""
    try:
        response = httpx.get(url, timeout=UPLOAD_TIMEOUT, follow_redirects=True)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ProviderUnavailableError(f"Could not fetch {url}: {exc}") from exc
    return response.content


def signed_url(path: str, bucket: str | None = None, expires_in: int = 3600) -> str | None:
    """A time limited URL for an object in a private bucket.

    Identity documents live in a private bucket on purpose, so there is no
    public URL to hand a reviewer. This mints one that expires, which means a
    link pasted into a chat or left in a browser history stops working rather
    than exposing an Aadhaar scan indefinitely.

    Returns None rather than raising: a reviewer should see a broken document
    panel, not a 500 that takes the whole queue down.
    """
    if not is_configured():
        return None

    bucket = bucket or settings.SUPABASE_BUCKET
    path = path.lstrip("/")

    try:
        response = httpx.post(
            f"{settings.SUPABASE_URL}/storage/v1/object/sign/{bucket}/{path}",
            json={"expiresIn": expires_in},
            headers={
                **_auth_headers(),
                "content-type": "application/json",
            },
            timeout=20,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        log.warning("sign_url_failed", path=path, bucket=bucket, error=str(exc))
        return None

    signed = response.json().get("signedURL") or response.json().get("signedUrl")
    if not signed:
        return None

    # Supabase returns a path like /object/sign/bucket/key?token=...
    return f"{settings.SUPABASE_URL}/storage/v1{signed}" if signed.startswith("/") else signed


def remove(paths: list[str], bucket: str | None = None) -> bool:
    """Delete objects from a bucket.

    Called when a listing is deleted. Without it the photographs stay in the
    bucket forever, unreachable because the row that pointed at them is gone,
    and still counted against the storage quota.

    Returns whether it worked rather than raising. A listing the artisan asked
    to remove should disappear even if the storage call fails: an orphaned file
    is a smaller problem than a delete that refuses to complete.
    """
    if not is_configured() or not paths:
        return False

    bucket = bucket or settings.SUPABASE_BUCKET

    try:
        response = httpx.request(
            "DELETE",
            f"{settings.SUPABASE_URL}/storage/v1/object/{bucket}",
            json={"prefixes": [p.lstrip("/") for p in paths]},
            headers={
                **_auth_headers(),
                "content-type": "application/json",
            },
            timeout=20,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        log.warning("storage_delete_failed", bucket=bucket, error=str(exc))
        return False

    return True


def path_from_url(url: str, bucket: str | None = None) -> str | None:
    """Recover the object key from a URL we handed out earlier.

    Images are stored as full public URLs on the row, but the storage API
    deletes by key. Returns None for anything that is not ours, so a seeded
    demo row pointing at Wikimedia can never make us try to delete someone
    else's file.
    """
    bucket = bucket or settings.SUPABASE_BUCKET
    marker = f"/storage/v1/object/public/{bucket}/"

    if not url or marker not in url:
        return None

    return url.split(marker, 1)[1].split("?", 1)[0] or None
