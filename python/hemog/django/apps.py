from django.apps import AppConfig
from django.core.checks import register


class HemogConfig(AppConfig):
    name = "hemog.django"
    label = "hemog"

    def ready(self):
        from hemog.django.checks import check_cards

        register(check_cards)
