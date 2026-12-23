"""Photo-rich Open Graph images, drawn by an engine written in Blood."""

import json
import subprocess
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from itertools import repeat
from pathlib import Path
from typing import NamedTuple

__all__ = ["Brand", "Card", "Design", "Item", "RenderError", "load", "render", "wall"]

ROOT = Path(__file__).parent
ENGINE = ROOT / "bin" / "hemog"
FALLBACK_FONT = (ROOT / "fonts" / "Geist-Bold.ttf").read_bytes()
REGULAR_FONT = (ROOT / "fonts" / "Geist-Regular.ttf").read_bytes()  # for templates: a wall is all bold


class RenderError(Exception):
    """The engine could not draw a card: unusable input, a timeout, or a crash."""


@dataclass(frozen=True)
class Item:
    """One photo of a wall. An empty `photo` is one that could not be fetched."""

    photo: bytes = field(repr=False)
    title: str = ""
    badge: str = ""  # a few characters in a disc: a score, a rank
    # what else a template shows inside {{#items}}, such as {{topic}}; `bytes` are images, and `wall` ignores it
    data: Mapping[str, object] = field(default_factory=dict)

    def __post_init__(self):
        only_bytes(self, "photo")


@dataclass(frozen=True)
class Brand:
    """What makes a site's cards its own. Colors are #rrggbb."""

    background: str = "#0b0b0b"
    text: str = "#f5f5f5"
    accent: str = "#d90429"
    font: bytes = field(default=b"", repr=False)  # a .ttf, .woff or .woff2: bold, or variable, drawn at each weight
    logo: bytes = field(default=b"", repr=False)  # SVG, PNG, WebP or JPEG, drawn up to 520×64
    backdrop: bytes = field(default=b"", repr=False)  # an image behind everything, 1200×630
    font_regular: bytes = field(default=b"", repr=False)  # for a template's regular text; `font` is the bold one

    def __post_init__(self):
        only_bytes(self, "font", "logo", "backdrop", "font_regular")


def only_bytes(thing, *names):
    """A path here would be joined to the bytes of the other files, or fail far from where it was written."""
    for name in names:
        value = getattr(thing, name)
        if not isinstance(value, (bytes, bytearray, memoryview)):
            kind = type(thing).__name__
            raise TypeError(f"{kind}.{name} should be the bytes of a file, not {type(value).__name__}: read it first")


@dataclass(frozen=True)
class Card:
    jpeg: bytes = field(repr=False)
    complete: bool  # False when a photo was missing or broken: worth drawing again later
    # what it could not show, in words: a name without a value, characters that no font has. It is drawn all the same
    warnings: tuple[str, ...] = ()


class Design(NamedTuple):
    template: str
    brand: Brand


def load(path: str | Path) -> Design:
    """
    A design made in the editor: the template at `path`, and the brand saved beside it, in card.json for card.html.
    `render(design.template, title, items, brand=design.brand)`.
    """
    path = Path(path)
    beside = path.with_suffix(".json")
    saved = json.loads(beside.read_text(encoding="utf-8")).get("brand", {}) if beside.exists() else {}
    names = {"fontRegular": "font_regular"}
    files = ("font", "fontRegular", "logo", "backdrop")
    brand = {
        names.get(name, name): (path.parent / value).read_bytes() if name in files else value
        for name, value in saved.items()
        if value
    }
    return Design(path.read_text(encoding="utf-8"), Brand(**brand))


def frame(
    title: str,
    items: Iterable[Item],
    drawn: dict,
    brand: Brand,
    quality: int,
    fonts: tuple[bytes, ...] = (),
    images: Iterable[bytes] = (),
    extras: Iterable[Mapping[str, object]] = (),
) -> bytes:
    """
    The engine's input: length-prefixed parts, described in engine/card.blood. `drawn` says what to draw; a template
    also takes the regular `fonts`, the `images` of its data after the photos, and the `extras` of each item.
    """
    items = list(items)
    card = {
        "title": title,
        **drawn,
        "quality": quality,
        "background": brand.background,
        "text": brand.text,
        "accent": brand.accent,
        "items": [{**more, "title": item.title, "badge": item.badge} for item, more in zip(items, extras or repeat({}))],
    }
    parts = [json.dumps(card).encode(), brand.font, FALLBACK_FONT, brand.logo, brand.backdrop, *fonts]
    parts += [*(item.photo for item in items), *images]
    return b"".join(chunk for part in parts for chunk in (len(part).to_bytes(4, "little"), part))


def run(data: bytes, threads: int, timeout: float) -> Card:
    # a process per card: a photo that crashes the decoder takes down one card, not the web server
    try:
        done = subprocess.run(
            [ENGINE],
            input=data,
            capture_output=True,
            timeout=timeout,
            env={"BLOOD_THREADS": str(threads)},
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise RenderError(str(error)) from error
    if done.returncode not in (0, 3):
        raise RenderError(done.stderr.decode(errors="replace").strip() or f"engine exited with {done.returncode}")
    warnings = tuple(done.stderr.decode(errors="replace").splitlines())
    return Card(done.stdout, complete=done.returncode == 0, warnings=warnings)


def wall(
    title: str,
    items: Iterable[Item],
    *,
    shape: str = "portrait",
    brand: Brand = Brand(),
    quality: int = 85,
    threads: int = 4,
    timeout: float = 10,
) -> Card:
    """
    A tilted wall of photos, the most important first, with the logo and `title` bottom left. `shape` is "portrait" or
    "landscape" (16:9, for videos). Photos that can't be read are left out; a short list repeats at the edges.
    """
    if shape not in ("portrait", "landscape"):
        raise ValueError(f"unknown shape: {shape!r}")
    return run(frame(title, items, {"shape": shape}, brand, quality), threads, timeout)


def render(
    template: str,
    title: str = "",
    items: Iterable[Item] = (),
    *,
    data: Mapping[str, object] | None = None,
    brand: Brand = Brand(),
    quality: int = 85,
    threads: int = 4,
    timeout: float = 10,
) -> Card:
    """
    A card drawn from `template`, an HTML and CSS text that shows `title`, `items` and the keys of `data`. A `bytes`
    value of `data` is an image, for `<img src="{{name}}">`. What a template can't use raises RenderError, naming it.
    """
    if not template:
        raise ValueError("the template must be the HTML text, not empty")
    images = []

    def values(data):
        out = {}
        for name, value in data.items():
            if isinstance(value, bytes):
                images.append(value)
                value = f"image:{len(images) - 1}"
            out[name] = value
        return out

    items = list(items)
    drawn = {"template": template, "data": values(data or {})}
    extras = [values(item.data) for item in items]
    fonts = (brand.font_regular, REGULAR_FONT)
    return run(frame(title, items, drawn, brand, quality, fonts, images, extras), threads, timeout)
