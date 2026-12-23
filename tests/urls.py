from django.urls import include, path

urlpatterns = [path("og/", include("hemog.django.urls"))]
