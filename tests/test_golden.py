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
        ("The best trips of the year", ITEMS, {"brand": Brand(logo=LOGO)}, "af447a6e744cc36daf018a6709cefca6"),
        (
            "New videos",
            ITEMS,
            {"shape": "landscape", "brand": Brand(background="#12233f", accent="#ffd166")},
            "e00d3989c88bd4084e4905cf6abb280b",
        ),
        ("Only a title", [], {}, "eac9b53b9bfc90246ec625e9857b9d1e"),
        (
            "Broken",
            [Item(b""), Item(PHOTOS[0][:4000]), Item(PHOTOS[1])],
            {"brand": Brand(backdrop=PHOTOS[2])},
            "b9219df241d6c936d8fa7987960816cf",
        ),
        (LONG, ITEMS[:2], {}, "59c1309baa340e13db704cd1cf5c3596"),
    ],
    ids=["portrait", "landscape", "empty", "broken", "long"],
)
def test_todays_cards_are_the_same(title, items, options, expected):
    assert md5(wall(title, items, **options).jpeg).hexdigest() == expected
