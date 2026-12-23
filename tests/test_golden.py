"""The cards of `wall()` must not change by a byte unless we mean it: sites cache them, and all platforms draw the same."""

from hashlib import md5
from pathlib import Path

import pytest

from hemog import Brand, Item, wall

PHOTOS = [path.read_bytes() for path in sorted(Path("examples/astro/src/assets").glob("*.jpg"))]
ITEMS = [Item(photo, f"Perché l'eredità {i}", str(7 + i / 10)) for i, photo in enumerate(PHOTOS)]
LOGO = (
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#e4572e"/></svg>'
)
LONG = "A very long title that has to be cut because it never seems to end, at all, ever, in any way whatsoever, really"


@pytest.mark.parametrize(
    ("title", "items", "options", "expected"),
    [
        ("The best trips of the year", ITEMS, {"brand": Brand(logo=LOGO)}, "f3674600249916ee20694af4d49fbcc1"),
        (
            "New videos",
            ITEMS,
            {"shape": "landscape", "brand": Brand(background="#12233f", accent="#ffd166")},
            "85fc05413512d6820d77874980fcb240",
        ),
        ("Only a title", [], {}, "94cd5ea9ae5c96f99b532f162d0a1731"),
        (
            "Broken",
            [Item(b""), Item(PHOTOS[0][:4000]), Item(PHOTOS[1])],
            {"brand": Brand(backdrop=PHOTOS[2])},
            "7020d7d16f0485cac1bd754c5ec9c7c2",
        ),
        (LONG, ITEMS[:2], {}, "9ea4d6944b20c94f0cd676c02757c663"),
    ],
    ids=["portrait", "landscape", "empty", "broken", "long"],
)
def test_todays_cards_are_the_same(title, items, options, expected):
    assert md5(wall(title, items, **options).jpeg).hexdigest() == expected
