from django.core.exceptions import SuspiciousOperation
from django.core.files.storage import default_storage
from django.core.signing import BadSignature
from django.http import Http404, HttpResponse

from hemog import Item, wall
from hemog.django.cards import brand, load


def read(name):
    try:
        with default_storage.open(name) as file:
            return file.read()
    except (OSError, SuspiciousOperation):
        return b""


def card(request, token):
    try:
        shape, title, rows = load(token)
    except BadSignature:
        raise Http404
    drawn = wall(title, [Item(read(name), text, badge) for name, text, badge in rows], shape=shape, brand=brand())
    response = HttpResponse(drawn.jpeg, content_type="image/jpeg")
    # a photo that couldn't be read may be back soon, and the page keeps giving the same URL: draw it again later
    response["Cache-Control"] = "public, max-age=31536000, immutable" if drawn.complete else "public, max-age=600"
    return response
