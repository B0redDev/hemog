"""Signed card URLs: the token holds everything drawn, so new content or a new look means a new URL."""

import hashlib
from functools import cache
from pathlib import Path

from django.conf import settings
from django.core import signing
from django.urls import reverse

from hemog import Brand

SALT = "hemog.card"
MAX_ITEMS = 12  # the boxes of the largest wall
FILES = ("font", "logo", "backdrop")
VERSION = 1  # bump it when the drawing changes


@cache
def brand():
    """The HEMOG setting as a Brand: colors as they are, `font`, `logo` and `backdrop` read from their paths."""
    options = getattr(settings, "HEMOG", {})
    return Brand(**{key: Path(value).read_bytes() if key in FILES else value for key, value in options.items()})


@cache
def look():
    """A digest of the brand, so that changing it changes every URL, past the caches of the old images."""
    look = brand()
    digest = hashlib.sha256(f"{VERSION} {look.background} {look.text} {look.accent}".encode())
    for data in (look.font, look.logo, look.backdrop):
        digest.update(hashlib.sha256(data).digest())
    return digest.hexdigest()[:8]


def value(item, key):
    return (item.get(key) if isinstance(item, dict) else getattr(item, key, None)) or ""


def row(item):
    photo = value(item, "photo")
    return [str(getattr(photo, "name", photo) or ""), str(value(item, "title")), str(value(item, "badge"))]


def card_url(title, items=(), shape="portrait"):
    """
    The path of a card. Items are dicts or objects with `photo` (an image field or a storage name), `title` and `badge`;
    those without a photo are skipped.
    """
    rows = []
    for item in items:
        if len(rows) == MAX_ITEMS:
            break
        if (fields := row(item))[0]:
            rows.append(fields)
    token = signing.Signer(salt=SALT).sign_object([look(), shape, str(title), rows], compress=True)
    return reverse("hemog:card", args=[token])


def load(token):
    """(shape, title, rows) of a token. Raises BadSignature when it isn't ours."""
    _, shape, title, rows = signing.Signer(salt=SALT).unsign_object(token)
    return shape, title, rows
