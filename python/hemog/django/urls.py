from django.urls import path

from hemog.django import views

app_name = "hemog"
urlpatterns = [path("<str:token>.jpg", views.card, name="card")]
