"""Signed card URLs: the token holds everything drawn, so new content or a new look means a new URL."""

import hashlib
from dataclasses import replace
from functools import cache, wraps
from pathlib import Path

from django.conf import settings
from django.core import signing
from django.urls import reverse

from hemog import Brand, load as load_design

SALT = "hemog.card"
MAX_ITEMS = 12  # the boxes of the largest wall
FILES = ("font", "font_regular", "logo", "backdrop")
VERSION = 1  # bump it when the drawing changes


def settled(load):
    """Loads once, or every time while developing, when the files are the ones being worked on."""
    kept = cache(load)

    @wraps(load)
    def get():
        return load() if settings.DEBUG else kept()

    get.cache_clear = kept.cache_clear
    return get


@settled
def brand():
    """The HEMOG setting's brand: colors as they are, `font`, `font_regular`, `logo` and `backdrop` read from paths."""
    options = getattr(settings, "HEMOG", {})
    own = {
        key: Path(value).read_bytes() if key in FILES else value
        for key, value in options.items()
        if key not in ("template", "site")
    }
    # what the editor saved with the template, unless the setting says otherwise
    return replace(load_design(options["template"]).brand, **own) if options.get("template") else Brand(**own)


@settled
def template():
    """The text of the file at HEMOG["template"], or "" to draw walls."""
    path = getattr(settings, "HEMOG", {}).get("template")
    return Path(path).read_text(encoding="utf-8") if path else ""


def site():
    return getattr(settings, "HEMOG", {}).get("site", "")


@settled
def look():
    """A digest of the brand and template: changing them changes every URL, past the caches of the old images."""
    look = brand()
    digest = hashlib.sha256(f"{VERSION} {look.background} {look.text} {look.accent}".encode())
    for data in (look.font, look.logo, look.backdrop):
        digest.update(hashlib.sha256(data).digest())
    # only what is set, so that the URLs of sites without it stay as they are
    if html := template():
        for text in (html, site()):
            digest.update(hashlib.sha256(text.encode()).digest())
    if look.font_regular:
        digest.update(hashlib.sha256(look.font_regular).digest())
    return digest.hexdigest()[:8]


def value(item, key):
    return (item.get(key) if isinstance(item, dict) else getattr(item, key, None)) or ""


def row(item):
    if not (("photo" in item) if isinstance(item, dict) else hasattr(item, "photo")):
        has = ", ".join(item) if isinstance(item, dict) else type(item).__name__
        raise ValueError(f"an item needs a photo, even an empty one: this has {has}")
    photo = value(item, "photo")
    fields = [str(getattr(photo, "name", photo) or ""), str(value(item, "title")), str(value(item, "badge"))]
    more = plain(value(item, "data") or {}) if template() else {}
    return [*fields, more] if more else fields


def plain(data):
    """The values of `data` as a token can hold them."""
    return {
        key: each if isinstance(each, (str, int, float)) else str(each) for key, each in data.items() if each is not None
    }


def card_url(title, items=(), shape="portrait", data=None):
    """
    The path of a card. Items are dicts or objects with `photo` (an image field or a storage name), `title` and `badge`;
    those without a photo are skipped. `data` has more values for the template, and so can each item in a `data` of its
    own: None is left out, and what isn't a string, a number or a boolean goes through str(). All of it can be read in
    the URL.
    """
    rows = []
    for item in items:
        if len(rows) == MAX_ITEMS:
            break
        if (fields := row(item))[0]:
            rows.append(fields)
    card = [look(), shape, str(title), rows]
    if extra := plain(data or {}):  # without it the token is as it has always been
        card.append(extra)
    token = signing.Signer(salt=SALT).sign_object(card, compress=True)
    return reverse("hemog:card", args=[token])


def load(token):
    """(shape, title, rows, data) of a token. Raises BadSignature when it isn't ours."""
    _, shape, title, rows, *data = signing.Signer(salt=SALT).unsign_object(token)
    return shape, title, rows, data[0] if data else {}
