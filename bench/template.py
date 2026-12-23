"""
The same template card drawn by hemog and by Takumi (takumi-py): a round photo beside a title and a line under it.
Takumi keeps its renderer from one card to the next, and no photo is seen twice. Run it as `python bench/template.py`;
cards land in bench/out.
"""

import base64

import takumi_py
from bench import OUT, RUNS, median, photo

import hemog

TITLE = "How we draw social cards in a few milliseconds, with no headless browser and no server farm to look after"
BY = "Ada Lovelace · 6 minute read"
TEMPLATE = """<style>
  body { display: flex; align-items: center; gap: 56px; padding: 0px 80px; background: #12233f }
  img { width: 340px; height: 340px; border-radius: 50% }
  .text { flex: 1; display: flex; flex-direction: column; gap: 24px; color: white }
  h1 { font-size: 60px; line-height: 1.15; line-clamp: 3 }
  p { font-size: 30px; line-height: 1.3 }
</style>
{{#cover}}<img src="{{cover}}">{{/cover}}<div class="text"><h1>{{title}}</h1><p>{{by}}</p></div>"""
CSS = """
.card { box-sizing:border-box; display:flex; align-items:center; gap:56px; width:1200px; height:630px; padding:0 80px; background:#12233f; font-family:Geist; color:#fff }
img { width:340px; height:340px; flex-shrink:0; border-radius:170px; object-fit:cover }
.text { flex:1; display:flex; flex-direction:column; gap:24px }
h1 { margin:0; font-size:60px; font-weight:700; line-height:1.15; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; text-overflow:ellipsis }
p { margin:0; font-size:30px; font-weight:400; line-height:1.3 }
"""


def page(shot):
    image = f'<img src="data:image/jpeg;base64,{base64.b64encode(shot).decode()}">' if shot else ""
    return f'<div class="card">{image}<div class="text"><h1>{TITLE}</h1><p>{BY}</p></div></div>'


def each(draw, inputs):
    """The median time of `draw`, over an input per run."""
    inputs = iter(inputs)
    return median(lambda: draw(next(inputs)))


def main():
    OUT.mkdir(exist_ok=True)
    renderer = takumi_py.Renderer()
    for data, weight in ((hemog.FALLBACK_FONT, 700), (hemog.REGULAR_FONT, 400)):
        renderer.register_font(takumi_py.FontResource(data, name="Geist", weight=weight))

    def takumi(markup):
        return renderer.render_html(markup, stylesheets=[CSS], width=1200, height=630, format="jpeg", quality=85)

    def ours(shot, threads=4):
        items = [hemog.Item(shot)] if shot else []
        return hemog.render(TEMPLATE, TITLE, items, data={"by": BY}, threads=threads).jpeg

    print(f"{'photo':12} {'takumi-py':>10} {'hemog, 1 thread':>16} {'4 threads':>10}")
    for size in (None, (800, 450), (1920, 1080), (3840, 2160)):
        name = f"{size[0]}x{size[1]}" if size else "none"
        # one more than the runs: the first is the card to look at, and warms Takumi up
        first, *shots = [photo(i, size) if size else b"" for i in range(RUNS + 1)]
        (OUT / f"template-{name}-takumi.jpg").write_bytes(takumi(page(first)))
        (OUT / f"template-{name}-hemog.jpg").write_bytes(ours(first))
        row = [each(takumi, [page(shot) for shot in shots]), each(lambda shot: ours(shot, 1), shots), each(ours, shots)]
        print(f"{name:12} {row[0]:7.0f} ms {row[1]:13.0f} ms {row[2]:7.0f} ms")


if __name__ == "__main__":
    main()
