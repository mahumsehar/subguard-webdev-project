import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers

from .models import Category, Expense, Subscription
from .services import create_default_categories

User = get_user_model()

HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


class RegisterSerializer(serializers.Serializer):
    """Validates the sign up form and creates the user."""

    username = serializers.CharField(min_length=3, max_length=30)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate_username(self, value):
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9_.]+$", value):
            raise serializers.ValidationError(
                "Use only letters, numbers, dots and underscores."
            )
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.lower()

    def validate(self, data):
        if data["password"] != data["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )
        try:
            validate_password(data["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return data

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
        )
        create_default_categories(user)
        return user


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email"]


class CategorySerializer(serializers.ModelSerializer):
    expense_count = serializers.IntegerField(source="expenses.count", read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "color", "expense_count"]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Category name cannot be empty.")
        user = self.context["request"].user
        clash = Category.objects.filter(user=user, name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("You already have a category with this name.")
        return value

    def validate_color(self, value):
        if not HEX_COLOR.match(value):
            raise serializers.ValidationError("Color must look like #1a2b3c.")
        return value


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_color = serializers.CharField(source="category.color", read_only=True)

    class Meta:
        model = Expense
        fields = [
            "id", "title", "amount", "date", "note",
            "category", "category_name", "category_color",
        ]

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Title cannot be empty.")
        return value

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than 0.")
        if value > 10_000_000:
            raise serializers.ValidationError("Amount is too large.")
        return value

    def validate_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date cannot be in the future.")
        return value

    def validate_category(self, value):
        # a user must not attach an expense to someone else's category
        if value.user_id != self.context["request"].user.id:
            raise serializers.ValidationError("Invalid category.")
        return value


class SubscriptionSerializer(serializers.ModelSerializer):
    monthly_cost = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    yearly_cost = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )

    class Meta:
        model = Subscription
        fields = [
            "id", "name", "amount", "billing_cycle", "next_billing_date",
            "is_active", "monthly_cost", "yearly_cost",
        ]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Subscription name cannot be empty.")
        return value

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than 0.")
        if value > 10_000_000:
            raise serializers.ValidationError("Amount is too large.")
        return value
