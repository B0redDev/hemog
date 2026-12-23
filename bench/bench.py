"""
The same wall drawn by hemog and by Takumi (takumi-py), with photos neither has seen before: every run starts from the
encoded files, as a server does for a new card. Run it as `python bench/bench.py`; cards land in bench/out.
"""

import base64
import html
import io
import os
import statistics
import time
from pathlib import Path

import takumi_py
from PIL import Image, ImageDraw, ImageFilter

import hemog

RUNS = 9
OUT = Path(__file__).parent / "out"
# (x, y, width, height) from the most visible box, as engine/wall.blood places them
PORTRAIT = [
    (658, 198, 240, 230), (916, 20, 240, 210), (916, 248, 240, 340), (658, -70, 240, 250), (400, 60, 240, 300),
    (1174, -30, 240, 360), (658, 446, 240, 210), (400, 378, 240, 360), (1174, 348, 240, 250), (916, 606, 240, 300),
    (658, 674, 240, 340), (1174, 616, 240, 230),
]  # fmt: skip
CSS = """
.card { position:relative; width:1200px; height:630px; overflow:hidden; background:#0b0b0b; font-family:Geist; font-weight:700; color:#fff }
.full { position:absolute; left:0; top:0; width:1200px; height:630px }
.left { mask-image:linear-gradient(to right, rgba(0,0,0,.2) 280px, #000 680px) }
.low { mask-image:linear-gradient(to top, transparent 0px, #000 300px) }
.wall { transform:rotate(-5deg); transform-origin:600px 315px }
.box { position:absolute; border-radius:16px; overflow:hidden; box-shadow:-32px 44px 80px rgba(0,0,0,.8) }
.box img { position:absolute; left:0; top:0; width:100%; height:100%; object-fit:cover }
.shade { position:absolute; left:0; bottom:0; width:100%; height:65%; background:linear-gradient(to bottom, transparent, #000) }
.title { position:absolute; left:16px; right:68px; bottom:12px; font-size:16px; line-height:1.12; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; text-overflow:ellipsis }
.badge { position:absolute; right:12px; bottom:12px; width:44px; height:44px; border-radius:22px; background:#d90429; font-size:22px; display:flex; align-items:center; justify-content:center }
.name { position:absolute; left:56px; bottom:50px; width:520px; font-size:34px }
"""


def photo(seed, size):
    """A photo-like JPEG: soft shapes and sensor noise."""
    width, height = size
    small = Image.new("RGB", (160, 90), (seed * 53 % 256, seed * 97 % 256, seed * 151 % 256))
    draw = ImageDraw.Draw(small)
    for i in range(40):
        x, y, r = (seed * 31 + i * 47) % 160, (seed * 17 + i * 29) % 90, 5 + (seed + i * 7) % 25
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(i * 61 % 256, (seed + i) * 83 % 256, i * seed * 13 % 256))
    image = small.resize(size, Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(width / 400))
    noise = Image.effect_noise(size, 18).convert("RGB")
    buffer = io.BytesIO()
    Image.blend(image, noise, 0.12).save(buffer, "JPEG", quality=88)
    return buffer.getvalue()


def page(title, items):
    boxes = "".join(
        f'<div class="box" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px">'
        f'<img src="data:image/jpeg;base64,{base64.b64encode(item.photo).decode()}"><div class="shade"></div>'
        f'<div class="title">{html.escape(item.title)}</div><div class="badge">{item.badge}</div></div>'
        for (x, y, w, h), item in zip(PORTRAIT, items, strict=True)
    )
    return (
        f'<div class="card"><div class="full left"><div class="full low"><div class="full wall">{boxes}</div></div></div>'
        f'<div class="name">{title}</div></div>'
    )


def median(draw):
    times = []
    for _ in range(RUNS):
        start = time.perf_counter()
        draw()
        times.append((time.perf_counter() - start) * 1000)
    return statistics.median(times)


def main():
    OUT.mkdir(exist_ok=True)
    font = takumi_py.FontResource(hemog.FALLBACK_FONT, name="Geist", weight=700)
    cores = len(os.sched_getaffinity(0))
    print(f"{'photos':12} {'takumi-py':>10} {'hemog, 1 thread':>16} {'4 threads':>10} {f'{cores} threads':>11}")
    for size in ((800, 450), (1920, 1080), (3840, 2160)):
        items = [hemog.Item(photo(i, size), f"Card number {i} has a title long enough to wrap", f"{i}.5") for i in range(12)]
        markup = page("Latest reviews", items)

        def takumi():
            renderer = takumi_py.Renderer()  # a new one, or it would reuse the decoded photos
            renderer.register_font(font)
            return renderer.render_html(markup, stylesheets=[CSS], width=1200, height=630, format="jpeg", quality=85)

        def ours(threads):
            return hemog.wall("Latest reviews", items, threads=threads).jpeg

        name = f"{size[0]}x{size[1]}"
        (OUT / f"{name}-takumi.jpg").write_bytes(takumi())
        (OUT / f"{name}-hemog.jpg").write_bytes(ours(4))
        row = [median(takumi)] + [median(lambda t=threads: ours(t)) for threads in (1, 4, cores)]
        print(f"{name:12} {row[0]:7.0f} ms {row[1]:13.0f} ms {row[2]:7.0f} ms {row[3]:8.0f} ms")


if __name__ == "__main__":
    main()
