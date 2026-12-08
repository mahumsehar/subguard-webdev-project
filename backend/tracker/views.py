from django.contrib.auth import authenticate, get_user_model
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Category, Expense, Subscription
from .serializers import (
    CategorySerializer,
    ExpenseSerializer,
    RegisterSerializer,
    SubscriptionSerializer,
    UserSerializer,
)
from .services import (
    build_summary,
    detect_anomalies,
    next_billing_after,
    seed_demo_data,
)

User = get_user_model()


# ------------------------------------------------------------------------------
# Authentication
# ------------------------------------------------------------------------------
@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    token, _ = Token.objects.get_or_create(user=user)
    return Response(
        {"token": token.key, "user": UserSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    identifier = (request.data.get("username") or "").strip()
    password = request.data.get("password") or ""
    if not identifier or not password:
        return Response(
            {"detail": "Please enter your username and password."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    # allow logging in with either username or email
    if "@" in identifier:
        match = User.objects.filter(email__iexact=identifier).first()
        identifier = match.username if match else identifier
    user = authenticate(username=identifier, password=password)
    if user is None:
        return Response(
            {"detail": "Wrong username or password."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data})


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
def me(request):
    return Response(UserSerializer(request.user).data)


# ------------------------------------------------------------------------------
# CRUD endpoints. Every queryset is filtered by request.user, so a user can
# only ever see and change their own data.
# ------------------------------------------------------------------------------
class OwnedModelViewSet(viewsets.ModelViewSet):
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class CategoryViewSet(OwnedModelViewSet):
    serializer_class = CategorySerializer

    def get_queryset(self):
        return Category.objects.filter(user=self.request.user)

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        count = category.expenses.count()
        if count:
            return Response(
                {"detail": f"This category has {count} expense(s). Move or delete them first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class ExpenseViewSet(OwnedModelViewSet):
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        qs = Expense.objects.filter(user=self.request.user).select_related("category")
        p = self.request.query_params
        if p.get("category"):
            qs = qs.filter(category_id=p["category"])
        if p.get("search"):
            qs = qs.filter(title__icontains=p["search"])
        if p.get("date_from"):
            qs = qs.filter(date__gte=p["date_from"])
        if p.get("date_to"):
            qs = qs.filter(date__lte=p["date_to"])
        return qs


class SubscriptionViewSet(OwnedModelViewSet):
    serializer_class = SubscriptionSerializer

    def get_queryset(self):
        return Subscription.objects.filter(user=self.request.user)

    @action(detail=True, methods=["post"])
    def renew(self, request, pk=None):
        """Mark a subscription as paid: move its next billing date forward one cycle."""
        sub = self.get_object()
        sub.next_billing_date = next_billing_after(sub.next_billing_date, sub.billing_cycle)
        sub.save(update_fields=["next_billing_date"])
        return Response(self.get_serializer(sub).data)


# ------------------------------------------------------------------------------
# Dashboard, alerts, demo data
# ------------------------------------------------------------------------------
@api_view(["GET"])
def dashboard(request):
    return Response(build_summary(request.user))


@api_view(["GET"])
def anomalies(request):
    return Response(detect_anomalies(request.user))


@api_view(["POST"])
def load_demo_data(request):
    if Expense.objects.filter(user=request.user).exists() or Subscription.objects.filter(
        user=request.user
    ).exists():
        return Response(
            {"detail": "Demo data can only be loaded into an empty account."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    expenses, subs = seed_demo_data(request.user)
    return Response(
        {"detail": f"Added {expenses} expenses and {subs} subscriptions."},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def clear_data(request):
    """Remove all expenses and subscriptions (keeps the account and categories)."""
    Expense.objects.filter(user=request.user).delete()
    Subscription.objects.filter(user=request.user).delete()
    return Response({"detail": "All data cleared."})
