"""What is wrong with the HEMOG setting, before a visitor finds out."""

from django.core.checks import Error, Warning

from hemog import RenderError, render, wall
from hemog.django.cards import brand, template


def check_cards(app_configs, **kwargs):
    try:
        look, html = brand(), template()
        render(html, "Title", brand=look) if html else wall("Title", [], brand=look)
    except RenderError as error:
        if isinstance(error.__cause__, OSError):
            return [Warning(f"The engine can't run here, so no card can be drawn: {error}", id="hemog.W001")]
        return [Error(f"No card can be drawn: {error}", hint="See the template and the brand in HEMOG.", id="hemog.E001")]
    except (OSError, TypeError, ValueError) as error:
        return [Error(f"The HEMOG setting can't be used: {error}", id="hemog.E002")]
    return []
