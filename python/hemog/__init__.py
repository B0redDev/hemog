"""Photo-rich Open Graph images, drawn by an engine written in Blood."""

import json
import subprocess
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

__all__ = ["Brand", "Card", "Item", "RenderError", "wall"]

ROOT = Path(__file__).parent
ENGINE = ROOT / "bin" / "hemog"
FALLBACK_FONT = (ROOT / "fonts" / "Geist-Bold.ttf").read_bytes()


class RenderError(Exception):
    """The engine could not draw a card: unusable input, a timeout, or a crash."""


@dataclass(frozen=True)
class Item:
    """One photo of a wall. An empty `photo` is one that could not be fetched."""

    photo: bytes = field(repr=False)
    title: str = ""
    badge: str = ""  # a few characters in a disc: a score, a rank


@dataclass(frozen=True)
class Brand:
    """What makes a site's cards its own. Colors are #rrggbb."""

    background: str = "#0b0b0b"
    text: str = "#f5f5f5"
    accent: str = "#d90429"
    font: bytes = field(default=b"", repr=False)  # a static TrueType font, ideally bold
    logo: bytes = field(default=b"", repr=False)  # SVG, PNG, WebP or JPEG, drawn up to 520×64
    backdrop: bytes = field(default=b"", repr=False)  # an image behind everything, 1200×630


@dataclass(frozen=True)
class Card:
    jpeg: bytes = field(repr=False)
    complete: bool  # False when a photo was missing or broken: worth drawing again later


def frame(title: str, items: Iterable[Item], shape: str, brand: Brand, quality: int) -> bytes:
    """The engine's input: length-prefixed parts, described in engine/card.blood."""
    items = list(items)
    card = {
        "title": title,
        "shape": shape,
        "quality": quality,
        "background": brand.background,
        "text": brand.text,
        "accent": brand.accent,
        "items": [{"title": item.title, "badge": item.badge} for item in items],
    }
    parts = [json.dumps(card).encode(), brand.font, FALLBACK_FONT, brand.logo, brand.backdrop]
    parts += [item.photo for item in items]
    return b"".join(chunk for part in parts for chunk in (len(part).to_bytes(4, "little"), part))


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
    # a process per card: a photo that crashes the decoder takes down one card, not the web server
    try:
        done = subprocess.run(
            [ENGINE],
            input=frame(title, items, shape, brand, quality),
            capture_output=True,
            timeout=timeout,
            env={"BLOOD_THREADS": str(threads)},
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise RenderError(str(error)) from error
    if done.returncode not in (0, 3):
        raise RenderError(done.stderr.decode(errors="replace").strip() or f"engine exited with {done.returncode}")
    return Card(done.stdout, complete=done.returncode == 0)
