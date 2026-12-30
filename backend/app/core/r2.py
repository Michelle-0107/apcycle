from functools import lru_cache
from io import BytesIO
from urllib.parse import urlparse
from uuid import UUID, uuid4

import boto3
from botocore.config import Config
from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import ApiError

MAX_EVIDENCE_BYTES = 500_000
MIN_LONGEST_EDGE = 1280
MAX_LONGEST_EDGE = 1600

_PIL_FORMAT_TO_MIME_EXT: dict[str, tuple[str, str]] = {
    "JPEG": ("image/jpeg", "jpg"),
    "PNG": ("image/png", "png"),
    "WEBP": ("image/webp", "webp"),
}


def validate_evidence_image(raw_bytes: bytes) -> tuple[str, str, int, int]:
    """Decode and strictly verify JPEG/PNG/WebP image under 500,000 bytes with longest edge 1280-1600 px."""
    size = len(raw_bytes)
    if size <= 0:
        raise ApiError(422, "Uploaded image file is empty.")
    if size >= MAX_EVIDENCE_BYTES:
        raise ApiError(422, "Evidence image must be smaller than 500 KB.")

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            width, height = img.size
            img.verify()
    except (UnidentifiedImageError, OSError, ValueError):
        raise ApiError(422, "Evidence must be a valid JPEG, PNG, or WebP image.")

    if fmt not in _PIL_FORMAT_TO_MIME_EXT:
        raise ApiError(422, "Only JPEG, PNG, and WebP images are accepted.")

    longest = max(width, height)
    if longest < MIN_LONGEST_EDGE or longest > MAX_LONGEST_EDGE:
        raise ApiError(
            422,
            f"Evidence image longest edge must be between {MIN_LONGEST_EDGE}px and {MAX_LONGEST_EDGE}px (got {longest}px).",
        )

    mime_type, ext = _PIL_FORMAT_TO_MIME_EXT[fmt]
    return mime_type, ext, width, height


@lru_cache(maxsize=1)
def _get_r2_client():
    settings = get_settings()
    if not (settings.R2_ENDPOINT and settings.R2_ACCESS_KEY_ID and settings.R2_SECRET_ACCESS_KEY and settings.R2_BUCKET):
        raise ApiError(502, "Cloudflare R2 storage is not configured on the server.")
    return boto3.client(
        "s3",
        endpoint_url=settings.R2_ENDPOINT,
        aws_access_key_id=settings.R2_ACCESS_KEY_ID,
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def upload_evidence_bytes(raw_bytes: bytes, *, uploader_id: UUID, folder: str = "evidence") -> dict[str, str]:
    """Validate an uploaded image and store it in Cloudflare R2, returning { key, url }."""
    mime_type, ext, _w, _h = validate_evidence_image(raw_bytes)
    settings = get_settings()
    public_base = settings.r2_public_base
    if not public_base.startswith("https://"):
        raise ApiError(502, "R2_PUBLIC_URL must be a valid https:// origin.")

    key = f"{folder}/{uploader_id}/{uuid4().hex}.{ext}"
    client = _get_r2_client()
    try:
        client.put_object(
            Bucket=settings.R2_BUCKET,
            Key=key,
            Body=raw_bytes,
            ContentType=mime_type,
            CacheControl="public, max-age=31536000, immutable",
        )
    except Exception as exc:
        raise ApiError(502, f"Failed to upload evidence image to R2: {type(exc).__name__}")

    return {"key": key, "url": f"{public_base}/{key}", "mimeType": mime_type, "size": len(raw_bytes)}


def is_valid_evidence_url(value: str | None) -> bool:
    """Match frontend httpApi.ts evidenceUrl() validation."""
    if not isinstance(value, str) or not value.startswith("https://"):
        return False
    try:
        parsed = urlparse(value)
    except ValueError:
        return False
    return bool(
        parsed.scheme == "https"
        and parsed.hostname
        and parsed.username is None
        and parsed.password is None
        and len(parsed.path) > 1
    )


def extract_storage_key(url: str) -> str:
    """Extract R2 object key from a verified evidence URL (strips R2_PUBLIC_URL prefix if present)."""
    if not is_valid_evidence_url(url):
        raise ApiError(422, "Provide a valid HTTPS evidence image URL.")
    public_base = get_settings().r2_public_base
    if public_base and url.startswith(public_base + "/"):
        key = url[len(public_base) + 1 :].lstrip("/")
        if key:
            return key
    parsed = urlparse(url)
    return parsed.path.lstrip("/")


def storage_key_to_url(storage_key: str) -> str:
    """Convert stored R2 object key back into a canonical https:// URL."""
    if storage_key.startswith("https://"):
        return storage_key
    public_base = get_settings().r2_public_base
    clean_key = storage_key.lstrip("/")
    if not public_base:
        return f"https://assets.apcycle.tech/{clean_key}"
    return f"{public_base}/{clean_key}"
