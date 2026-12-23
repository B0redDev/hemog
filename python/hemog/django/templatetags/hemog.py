from django import template

from hemog.django.cards import card_url

register = template.Library()


@register.simple_tag(takes_context=True)
def og_image(context, title, items=(), shape="portrait", **data):
    """
    The absolute URL of a card, for <meta property="og:image">. Other keyword arguments are values for the template of
    HEMOG["template"]: strings, numbers and booleans as they are, None left out, anything else as its str(). Images
    can't be passed this way, only as the photos of `items`.
    """
    url = card_url(title, items, shape, data)
    request = context.get("request")
    return request.build_absolute_uri(url) if request else url
