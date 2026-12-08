from django.conf import settings
from django.db import models


class Category(models.Model):
    """A spending category such as Food or Rent. Each category belongs to one user."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="categories"
    )
    name = models.CharField(max_length=40)
    color = models.CharField(max_length=7, default="#6366f1")  # hex colour used in charts

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "name"], name="unique_category_per_user"
            )
        ]

    def __str__(self):
        return self.name


class Expense(models.Model):
    """One spending entry: what, how much, when, and in which category."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="expenses"
    )
    category = models.ForeignKey(
        Category, on_delete=models.CASCADE, related_name="expenses"
    )
    title = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    date = models.DateField()
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]

    def __str__(self):
        return f"{self.title} ({self.amount})"


class Subscription(models.Model):
    """A recurring payment such as Netflix or Spotify."""

    CYCLE_CHOICES = [
        ("weekly", "Weekly"),
        ("monthly", "Monthly"),
        ("yearly", "Yearly"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscriptions"
    )
    name = models.CharField(max_length=60)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    billing_cycle = models.CharField(
        max_length=10, choices=CYCLE_CHOICES, default="monthly"
    )
    next_billing_date = models.DateField()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["next_billing_date", "name"]

    def __str__(self):
        return self.name

    @property
    def monthly_cost(self):
        """Cost normalised to one month so different cycles can be compared."""
        if self.billing_cycle == "weekly":
            return self.amount * 52 / 12
        if self.billing_cycle == "yearly":
            return self.amount / 12
        return self.amount

    @property
    def yearly_cost(self):
        return self.monthly_cost * 12
