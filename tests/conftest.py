import io

import django
import pytest
from django.conf import settings
from PIL import Image


def pytest_configure():
    settings.configure(
        SECRET_KEY="test",
        ALLOWED_HOSTS=["testserver"],
        ROOT_URLCONF="tests.urls",
        INSTALLED_APPS=["hemog.django"],
        TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates", "APP_DIRS": True}],
        HEMOG={"accent": "#00ff00"},
    )
    django.setup()


@pytest.fixture
def photo():
    def make(color="#3366cc", size=(640, 480), kind="JPEG", **options):
        buffer = io.BytesIO()
        Image.new("RGB", size, color).save(buffer, kind, **options)
        return buffer.getvalue()

    return make
