from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

# The router creates list/create/detail/update/delete URLs for us
router = DefaultRouter()
router.register("categories", views.CategoryViewSet, basename="category")
router.register("expenses", views.ExpenseViewSet, basename="expense")
router.register("subscriptions", views.SubscriptionViewSet, basename="subscription")

urlpatterns = [
    path("auth/register/", views.register),
    path("auth/login/", views.login),
    path("auth/logout/", views.logout),
    path("auth/me/", views.me),
    path("dashboard/", views.dashboard),
    path("anomalies/", views.anomalies),
    path("demo/load/", views.load_demo_data),
    path("demo/clear/", views.clear_data),
    path("", include(router.urls)),
]
