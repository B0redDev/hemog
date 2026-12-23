from django import template

from hemog.django.cards import card_url

register = template.Library()


@register.simple_tag(takes_context=True)
def og_image(context, title, items=(), shape="portrait"):
    """The absolute URL of a card, for <meta property="og:image">."""
    url = card_url(title, items, shape)
    request = context.get("request")
    return request.build_absolute_uri(url) if request else url
