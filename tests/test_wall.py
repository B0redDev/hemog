import io

import pytest
from PIL import Image

from hemog import Brand, Item, RenderError, wall

CLEAR = (1040, 130)  # inside a box of either shape, right of the fade


def pixels(card):
    image = Image.open(io.BytesIO(card.jpeg))
    assert (image.format, image.size) == ("JPEG", (1200, 630))
    return image.convert("RGB")


def close(pixel, expected, tolerance=6):
    return all(abs(a - b) <= tolerance for a, b in zip(pixel, expected, strict=True))


@pytest.mark.parametrize("shape", ["portrait", "landscape"])
@pytest.mark.parametrize("kind", ["JPEG", "PNG", "WEBP", "GIF"])
def test_draws_photos_of_every_format(photo, shape, kind):
    card = wall("Reviews", [Item(photo(kind=kind))], shape=shape)
    assert card.complete
    assert close(pixels(card).getpixel(CLEAR), (0x33, 0x66, 0xCC))


def test_a_missing_or_broken_photo_leaves_the_card_incomplete(photo):
    good = photo()
    noise = io.BytesIO()
    Image.effect_noise((800, 600), 100).convert("RGB").save(noise, "JPEG")
    for bad in (b"", b"not an image", noise.getvalue()[:20_000]):
        card = wall("Reviews", [Item(bad, "Broken", "1"), Item(good, "Good", "9")])
        assert not card.complete
        pixels(card)


def test_a_card_without_photos_or_title_is_the_background():
    card = wall("", [], brand=Brand(background="#204060"))
    assert card.complete
    assert close(pixels(card).getpixel(CLEAR), (0x20, 0x40, 0x60))


def test_exif_orientation_is_applied():
    exif = Image.Exif()
    exif[0x0112] = 6
    sideways = Image.new("RGB", (800, 400), "#ff0000")  # turned upright: red above blue
    sideways.paste("#0000ff", (400, 0, 800, 400))
    buffer = io.BytesIO()
    sideways.save(buffer, "JPEG", exif=exif, quality=95)
    image = pixels(wall("", [Item(buffer.getvalue())]))
    assert image.getpixel((780, 230))[0] > 200
    assert image.getpixel((780, 390))[2] > 200


def test_logo_can_be_svg_or_bitmap(photo):
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20"><rect width="100" height="20" fill="#fff"/></svg>'
    for logo in (svg, photo("#ffffff", (1000, 200), "PNG")):
        image = pixels(wall("", [], brand=Brand(logo=logo)))
        assert close(image.getpixel((200, 540)), (255, 255, 255))


@pytest.mark.parametrize(
    "text", ["A" * 400, "日本語 🎮 Ω", "Perché l'eredità è già qui…", "<b>&amp;</b>", "two\nlines", "\u202eabc\x00"]
)
def test_any_text_is_drawn(photo, text):
    pixels(wall(text, [Item(photo(), text, text)] * 20))


def test_unusable_input_raises():
    with pytest.raises(RenderError, match="color"):
        wall("x", [], brand=Brand(accent="red; }"))
    with pytest.raises(RenderError, match="font"):
        wall("x", [], brand=Brand(font=b"OTTO not a TrueType font"))
    with pytest.raises(RenderError, match="logo"):
        wall("x", [], brand=Brand(logo=b"nope"))
    with pytest.raises(ValueError, match="shape"):
        wall("x", [], shape="round")
    with pytest.raises(RenderError, match="timed out"):
        wall("x", [], timeout=0.0001)
