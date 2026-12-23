import io
from datetime import date
from types import SimpleNamespace

import pytest
from django.core import signing
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.template import Context, Template
from django.test import Client, RequestFactory, override_settings
from PIL import Image

from hemog.django import cards
from hemog.django.cards import card_url
from hemog.django.checks import check_cards
from tests.test_wall import close

# a photo, then a red box when there is an author and a green one when there is a site
TEMPLATE = """<style>
  body { background: #102030 }
  img, div { position: absolute; top: 0px; width: 200px; height: 200px }
  img { left: 0px }
  .author { left: 300px; background: #ff0000 }
  .site { left: 600px; background: #00ff00 }
</style>
<img src="{{cover}}">{{#author}}<div class="author"></div>{{/author}}{{#site}}<div class="site"></div>{{/site}}"""


@pytest.fixture(autouse=True)
def media(tmp_path):
    with override_settings(MEDIA_ROOT=tmp_path):
        yield


def forget():
    for cached in (cards.brand, cards.template, cards.look):
        cached.cache_clear()


@pytest.fixture
def template_settings(tmp_path):
    path = tmp_path / "card.html"
    path.write_text(TEMPLATE)
    with override_settings(HEMOG={"template": path, "site": "Example"}):
        forget()
        yield
    forget()


def token(url):
    return url.removeprefix("/og/").removesuffix(".jpg")


def test_draws_the_template_of_the_settings_with_the_extra_data(photo, template_settings):
    name = default_storage.save("covers/a.jpg", ContentFile(photo()))
    context = Context({"items": [{"photo": name}]})
    url = Template('{% load hemog %}{% og_image "Reviews" items author="Ada" %}').render(context)
    response = Client().get(url)
    assert response.status_code == 200
    image = Image.open(io.BytesIO(response.content)).convert("RGB")
    assert close(image.getpixel((100, 100)), (0x33, 0x66, 0xCC))
    assert close(image.getpixel((400, 100)), (255, 0, 0))
    assert close(image.getpixel((700, 100)), (0, 255, 0))


def test_items_carry_their_own_data_when_there_is_a_template(photo, template_settings):
    name = default_storage.save("covers/a.jpg", ContentFile(photo()))
    url = card_url("A", [{"photo": name, "data": {"day": date(2026, 1, 2), "draft": None}, "secret": "x"}, {"photo": name}])
    assert cards.load(token(url))[2] == [[name, "", "", {"day": "2026-01-02"}], [name, "", ""]]
    assert Client().get(url).status_code == 200


def test_the_brand_saved_with_the_template_is_the_default(tmp_path):
    (tmp_path / "card.html").write_text(TEMPLATE)
    (tmp_path / "card.json").write_text('{"brand": {"accent": "#00ff00", "text": "#111111"}}')
    with override_settings(HEMOG={"template": tmp_path / "card.html", "accent": "#0000ff"}):
        forget()
        assert (cards.brand().accent, cards.brand().text) == ("#0000ff", "#111111")
    forget()


@pytest.mark.parametrize(
    ("setting", "says"),
    [
        ({}, None),
        ({"accnt": "#ffffff"}, "accnt"),
        ({"logo": "/nowhere/logo.svg"}, "/nowhere/logo.svg"),
        ({"accent": "red"}, "red"),
        ({"template": "bad.html"}, "span"),
    ],
)
def test_the_check_finds_what_is_wrong_with_the_setting(tmp_path, monkeypatch, setting, says):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "bad.html").write_text("<span>x</span>")
    with override_settings(HEMOG=setting):
        forget()
        found = check_cards(None)
    forget()
    assert [error.is_serious() for error in found] == ([True] if says else [])
    assert not says or says in found[0].msg


def test_an_item_without_a_photo_key_is_refused():
    with pytest.raises(ValueError, match="this has image, title"):
        card_url("A", [{"image": "a.jpg", "title": "A"}])
    assert cards.load(token(card_url("A", [{"photo": None}])))[2] == []


def test_tokens_carry_extra_data_only_when_there_is_some():
    signer = signing.Signer(salt=cards.SALT)
    assert len(signer.unsign_object(token(card_url("A", data={"draft": None})))) == 4
    url = card_url("A", data={"day": date(2026, 1, 2), "n": 3, "new": False, "draft": None})
    assert cards.load(token(url))[3] == {"day": "2026-01-02", "n": 3, "new": False}
    published = signer.sign_object(["0" * 8, "portrait", "A", []], compress=True)  # as the URLs already out there
    assert Client().get(f"/og/{published}.jpg").status_code == 200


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
