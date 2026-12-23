from types import SimpleNamespace

import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.template import Context, Template
from django.test import Client, RequestFactory, override_settings

from hemog.django.cards import card_url


@pytest.fixture(autouse=True)
def media(tmp_path):
    with override_settings(MEDIA_ROOT=tmp_path):
        yield


def test_the_tag_gives_an_absolute_url_that_draws_the_card(photo):
    name = default_storage.save("covers/a.jpg", ContentFile(photo()))
    items = [{"photo": name, "title": "A", "badge": 9.5}, SimpleNamespace(photo=SimpleNamespace(name=name), title="B")]
    context = Context({"request": RequestFactory().get("/reviews/"), "items": items})
    url = Template('{% load hemog %}{% og_image "Reviews" items %}').render(context)
    assert url.startswith("http://testserver/og/")
    response = Client().get(url)
    assert (response.status_code, response["Content-Type"]) == (200, "image/jpeg")
    assert response["Cache-Control"] == "public, max-age=31536000, immutable"


def test_a_missing_upload_is_cached_briefly():
    for name in ("covers/gone.jpg", "../../etc/passwd"):
        response = Client().get(card_url("Reviews", [{"photo": name}]))
        assert (response.status_code, response["Cache-Control"]) == (200, "public, max-age=600")


def test_the_same_card_has_the_same_url_and_items_without_a_photo_are_skipped():
    assert card_url("A", [{"photo": "a.jpg"}]) == card_url("A", [{"photo": ""}, {"photo": "a.jpg", "title": None}])
    assert card_url("A") != card_url("B")


def test_a_tampered_token_is_not_found():
    url = card_url("Reviews")
    changed = url[:-5] + ("A" if url[-5] != "A" else "B") + ".jpg"
    for path in (changed, "/og/garbage.jpg", "/og/a:b.jpg"):
        assert Client().get(path).status_code == 404
