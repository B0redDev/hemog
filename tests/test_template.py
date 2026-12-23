import pytest

from hemog import FALLBACK_FONT, Brand, Item, RenderError, load, render
from tests.test_wall import close, pixels

CARD = """<style>
  body { background: #102030 }
  img { position: absolute; top: 100px; width: 200px; height: 200px }
  .cover { left: 100px; width: 400px; height: 300px }
  .avatar { left: 600px }
  .mark { left: 900px }
  .text { position: absolute; left: 100px; right: 100px; top: 450px }
  h1 { font-size: 60px }
  p { font-size: 30px }
</style>
<img class="cover" src="{{cover}}"><img class="avatar" src="{{avatar}}"><img class="mark" src="{{mark}}">
<div class="text"><h1>{{title}}</h1><p>{{author}}</p></div>"""


def test_a_card_says_what_it_could_not_show():
    card = render("<h1>{{title}}</h1><p>{{titel}}</p>", "日本 ok")
    assert card.complete
    assert card.warnings == (
        "{{titel}} has no value",
        "no font has 日本: a brand font that has them would draw them",
    )
    assert render("<h1>{{title}}</h1>{{#gone}}{{gone}}{{/gone}}", "Perché\u00a0no?").warnings == ()


def test_what_would_be_ignored_is_refused():
    with pytest.raises(RenderError, match="is it a path"):
        render("card.html")
    with pytest.raises(TypeError, match="Brand.logo should be the bytes"):
        Brand(logo="logo.svg")
    with pytest.raises(TypeError, match="Item.photo should be the bytes"):
        Item("cover.jpg")


def test_loads_a_design_with_the_brand_beside_it(tmp_path):
    (tmp_path / "card.html").write_text("<h1>{{title}}</h1>")
    assert load(tmp_path / "card.html") == ("<h1>{{title}}</h1>", Brand())
    (tmp_path / "card.json").write_text('{"brand": {"accent": "#00ff00", "font": "card.font.ttf", "logo": ""}, "data": {}}')
    (tmp_path / "card.font.ttf").write_bytes(FALLBACK_FONT)
    assert load(str(tmp_path / "card.html")).brand == Brand(accent="#00ff00", font=FALLBACK_FONT)


def test_an_item_shows_what_else_it_has(photo):
    html = '{{#items}}<p>{{topic}} {{title}}</p><img src="{{face}}" style="width: 90px; height: 90px">{{/items}}'
    face = photo("#cc3333")
    drawn = render(html, items=[Item(photo(), "One", data={"topic": "Zelda", "title": "no", "face": face})])
    same = render('<p>Zelda One</p><img src="{{face}}" style="width: 90px; height: 90px">', items=[Item(photo())], data={"face": face})
    assert drawn.jpeg == same.jpeg


def test_draws_the_title_the_photos_and_the_data(photo):
    items = [Item(photo())]
    data = {"author": "Ada", "avatar": photo("#cc3333"), "mark": photo("#33cc33", kind="PNG")}
    card = render(CARD, "Hello", items, data=data)
    assert card.complete
    image = pixels(card)
    assert close(image.getpixel((300, 250)), (0x33, 0x66, 0xCC))
    assert close(image.getpixel((700, 200)), (0xCC, 0x33, 0x33))
    assert close(image.getpixel((1000, 200)), (0x33, 0xCC, 0x33))
    assert close(image.getpixel((50, 50)), (0x10, 0x20, 0x30))
    assert render(CARD, "Bye", items, data=data).jpeg != card.jpeg
    assert render(CARD, "Hello", items, data={**data, "author": "Bob"}).jpeg != card.jpeg


def test_a_template_that_cannot_be_drawn_says_why():
    with pytest.raises(RenderError, match="box-shadow"):
        render("<style>h1 { box-shadow: 0 0 4px black }</style><h1>x</h1>")
    with pytest.raises(RenderError, match="span"):
        render("<span>x</span>")
    with pytest.raises(ValueError, match="template"):
        render("")


def test_html_in_a_value_is_drawn_as_text():
    template = "<style>p { font-size: 60px }</style><p>{{x}}</p>"
    # read as markup, a span would be an error
    assert render(template, data={"x": "<span>hi</span>"}).jpeg != render(template).jpeg


def test_font_regular_draws_the_regular_text():
    template = '<p style="font-size: 60px{}">Hello</p>'
    swapped = render(template.format(""), brand=Brand(font_regular=FALLBACK_FONT)).jpeg  # the bold Geist
    assert swapped == render(template.format("; font-weight: bold")).jpeg
    assert swapped != render(template.format("")).jpeg
