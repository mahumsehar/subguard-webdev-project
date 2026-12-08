from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Category, Expense
from .services import add_months, create_default_categories, detect_anomalies

User = get_user_model()

REGISTER = {
    "username": "fazal",
    "email": "fazal@example.com",
    "password": "StrongPass123",
    "confirm_password": "StrongPass123",
}


class AuthTests(APITestCase):
    def test_register_login_and_me(self):
        r = self.client.post("/api/auth/register/", REGISTER, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertIn("token", r.data)
        # default categories were created
        self.assertEqual(Category.objects.filter(user__username="fazal").count(), 8)

        r = self.client.post(
            "/api/auth/login/", {"username": "fazal", "password": "StrongPass123"}, format="json"
        )
        self.assertEqual(r.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION="Token " + r.data["token"])
        self.assertEqual(self.client.get("/api/auth/me/").data["username"], "fazal")

    def test_login_with_email(self):
        self.client.post("/api/auth/register/", REGISTER, format="json")
        r = self.client.post(
            "/api/auth/login/",
            {"username": "fazal@example.com", "password": "StrongPass123"},
            format="json",
        )
        self.assertEqual(r.status_code, 200)

    def test_register_validation(self):
        bad = dict(REGISTER, confirm_password="different")
        r = self.client.post("/api/auth/register/", bad, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("confirm_password", r.data)

        r = self.client.post("/api/auth/register/", dict(REGISTER, password="123", confirm_password="123"), format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("password", r.data)

    def test_duplicate_username(self):
        self.client.post("/api/auth/register/", REGISTER, format="json")
        r = self.client.post("/api/auth/register/", dict(REGISTER, username="FAZAL", email="x@y.com"), format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("username", r.data)

    def test_wrong_password(self):
        self.client.post("/api/auth/register/", REGISTER, format="json")
        r = self.client.post("/api/auth/login/", {"username": "fazal", "password": "nope"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_protected_endpoint_needs_token(self):
        self.assertEqual(self.client.get("/api/expenses/").status_code, 401)


class ExpenseTests(APITestCase):
    def setUp(self):
        r = self.client.post("/api/auth/register/", REGISTER, format="json")
        self.client.credentials(HTTP_AUTHORIZATION="Token " + r.data["token"])
        self.user = User.objects.get(username="fazal")
        self.food = Category.objects.get(user=self.user, name="Food")

    def payload(self, **kw):
        data = {
            "title": "Lunch",
            "amount": 450,
            "date": str(timezone.localdate()),
            "category": self.food.id,
        }
        data.update(kw)
        return data

    def test_crud(self):
        r = self.client.post("/api/expenses/", self.payload(), format="json")
        self.assertEqual(r.status_code, 201)
        eid = r.data["id"]
        self.assertEqual(r.data["category_name"], "Food")

        r = self.client.patch(f"/api/expenses/{eid}/", {"amount": 500}, format="json")
        self.assertEqual(r.data["amount"], 500)

        self.assertEqual(len(self.client.get("/api/expenses/").data), 1)
        self.assertEqual(self.client.delete(f"/api/expenses/{eid}/").status_code, 204)
        self.assertEqual(len(self.client.get("/api/expenses/").data), 0)

    def test_validation(self):
        r = self.client.post("/api/expenses/", self.payload(amount=-5), format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("amount", r.data)

        future = str(timezone.localdate() + timedelta(days=3))
        r = self.client.post("/api/expenses/", self.payload(date=future), format="json")
        self.assertIn("date", r.data)

        r = self.client.post("/api/expenses/", self.payload(title="   "), format="json")
        self.assertIn("title", r.data)

    def test_cannot_see_other_users_data(self):
        self.client.post("/api/expenses/", self.payload(), format="json")
        other = User.objects.create_user("other", "o@example.com", "StrongPass123")
        create_default_categories(other)
        from rest_framework.authtoken.models import Token
        token = Token.objects.create(user=other)
        self.client.credentials(HTTP_AUTHORIZATION="Token " + token.key)
        self.assertEqual(len(self.client.get("/api/expenses/").data), 0)
        # and cannot use someone else's category
        r = self.client.post("/api/expenses/", self.payload(), format="json")
        self.assertEqual(r.status_code, 400)

    def test_category_with_expenses_cannot_be_deleted(self):
        self.client.post("/api/expenses/", self.payload(), format="json")
        r = self.client.delete(f"/api/categories/{self.food.id}/")
        self.assertEqual(r.status_code, 400)


class SubscriptionTests(APITestCase):
    def setUp(self):
        r = self.client.post("/api/auth/register/", REGISTER, format="json")
        self.client.credentials(HTTP_AUTHORIZATION="Token " + r.data["token"])

    def test_crud_and_renew(self):
        due = timezone.localdate() + timedelta(days=2)
        r = self.client.post(
            "/api/subscriptions/",
            {"name": "Netflix", "amount": 1100, "billing_cycle": "monthly", "next_billing_date": str(due)},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["yearly_cost"], 13200)
        sid = r.data["id"]

        r = self.client.post(f"/api/subscriptions/{sid}/renew/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["next_billing_date"], str(add_months(due, 1)))

        self.assertEqual(self.client.delete(f"/api/subscriptions/{sid}/").status_code, 204)

    def test_invalid_amount(self):
        r = self.client.post(
            "/api/subscriptions/",
            {"name": "X", "amount": 0, "billing_cycle": "monthly", "next_billing_date": "2030-01-01"},
            format="json",
        )
        self.assertEqual(r.status_code, 400)


class AnomalyTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("u", "u@example.com", "StrongPass123")
        create_default_categories(self.user)
        self.food = Category.objects.get(user=self.user, name="Food")

    def add(self, amount, days_ago):
        return Expense.objects.create(
            user=self.user, category=self.food, title="x",
            amount=Decimal(amount), date=timezone.localdate() - timedelta(days=days_ago),
        )

    def test_flags_spike(self):
        for i, amt in enumerate([400, 450, 500, 420, 480, 460, 440]):
            self.add(amt, 20 + i)
        spike = self.add(9000, 2)
        result = detect_anomalies(self.user)
        self.assertEqual([a["id"] for a in result], [spike.id])
        self.assertEqual(result[0]["severity"], "high")

    def test_needs_enough_history(self):
        self.add(400, 10)
        self.add(9000, 2)
        self.assertEqual(detect_anomalies(self.user), [])

    def test_normal_spending_not_flagged(self):
        for i, amt in enumerate([400, 450, 500, 420, 480, 460, 440, 470]):
            self.add(amt, 10 + i)
        self.assertEqual(detect_anomalies(self.user), [])


class DemoAndDashboardTests(APITestCase):
    def setUp(self):
        r = self.client.post("/api/auth/register/", REGISTER, format="json")
        self.client.credentials(HTTP_AUTHORIZATION="Token " + r.data["token"])

    def test_demo_data_and_dashboard(self):
        r = self.client.post("/api/demo/load/")
        self.assertEqual(r.status_code, 201)
        # second time is refused
        self.assertEqual(self.client.post("/api/demo/load/").status_code, 400)

        d = self.client.get("/api/dashboard/").data
        self.assertEqual(len(d["monthly"]), 6)
        self.assertGreater(d["active_subscriptions"], 0)
        self.assertGreaterEqual(d["anomaly_count"], 3)  # the three planted spikes

        names = {a["title"] for a in self.client.get("/api/anomalies/").data}
        self.assertTrue({"Family wedding dinner", "Laptop bag and shoes", "Airport taxi both ways"} <= names)

        self.assertEqual(self.client.post("/api/demo/clear/").status_code, 200)
        self.assertEqual(len(self.client.get("/api/expenses/").data), 0)
