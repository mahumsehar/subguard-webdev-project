"""
Business logic lives here so the views stay short and easy to read.

1. create_default_categories : gives every new user a starter set of categories
2. detect_anomalies          : the Z-score "unusual spending" check
3. build_summary             : numbers and chart data for the dashboard
4. seed_demo_data            : fills an empty account with realistic demo data
"""
import calendar
import random
import statistics
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from .models import Category, Expense, Subscription

DEFAULT_CATEGORIES = [
    # colours come from the SubGuard palette (coral, teal, yellow, lavender, plum)
    ("Food", "#F08068"),
    ("Transport", "#4D9B86"),
    ("Bills", "#E5B84E"),
    ("Shopping", "#A58AC7"),
    ("Entertainment", "#6741A5"),
    ("Health", "#F4B3A3"),
    ("Subscriptions", "#4A4360"),
    ("Other", "#81798A"),
]

# --- Anomaly settings (easy to explain in the viva) ---------------------------
MIN_HISTORY = 5       # need at least this many expenses in a category
Z_THRESHOLD = 2.0     # how many standard deviations above normal counts as unusual
MIN_RATIO = 2.0       # and it must be at least 2x the usual amount (avoids flagging small differences)
LOOKBACK_DAYS = 90    # only show unusual expenses from the last 90 days


def create_default_categories(user):
    for name, color in DEFAULT_CATEGORIES:
        Category.objects.get_or_create(user=user, name=name, defaults={"color": color})


def add_months(d, months):
    """Move a date forward by N months, keeping the day valid (31 Jan + 1 month = 28 Feb)."""
    month_index = d.month - 1 + months
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    day = min(d.day, calendar.monthrange(year, month)[1])
    return d.replace(year=year, month=month, day=day)


def next_billing_after(d, cycle):
    if cycle == "weekly":
        return d + timedelta(days=7)
    if cycle == "yearly":
        return add_months(d, 12)
    return add_months(d, 1)


# ------------------------------------------------------------------------------
# Anomaly detection
# ------------------------------------------------------------------------------
def detect_anomalies(user):
    """
    For each category we compare every recent expense with the usual spending
    in that category.

        z = (amount - average of the OTHER expenses) / standard deviation of the OTHER expenses

    If z is 2 or more (and the amount is at least 2x the usual), the expense
    is far above normal, so we flag it.
    We leave the expense itself out of the average, otherwise one huge expense
    would hide itself by pulling the average up.
    """
    today = timezone.localdate()
    since = today - timedelta(days=LOOKBACK_DAYS)

    by_category = defaultdict(list)
    for e in Expense.objects.filter(user=user).select_related("category"):
        by_category[e.category_id].append(e)

    flagged = []
    for expenses in by_category.values():
        if len(expenses) < MIN_HISTORY:
            continue  # not enough history to say what "normal" is
        for e in expenses:
            if e.date < since:
                continue
            others = [float(x.amount) for x in expenses if x.id != e.id]
            mean = statistics.mean(others)
            sd = statistics.pstdev(others)
            if sd == 0:
                continue
            z = (float(e.amount) - mean) / sd
            if z >= Z_THRESHOLD and float(e.amount) >= mean * MIN_RATIO:
                flagged.append(
                    {
                        "id": e.id,
                        "title": e.title,
                        "amount": float(e.amount),
                        "date": e.date,
                        "category": e.category.name,
                        "category_color": e.category.color,
                        "usual_amount": round(mean, 2),
                        "times_usual": round(float(e.amount) / mean, 1) if mean else None,
                        "z_score": round(z, 2),
                        "severity": "high" if z >= 3 else "medium",
                    }
                )
    flagged.sort(key=lambda a: (a["date"], a["z_score"]), reverse=True)
    return flagged


# ------------------------------------------------------------------------------
# Dashboard
# ------------------------------------------------------------------------------
def month_start(d):
    return d.replace(day=1)


def total(qs):
    return float(qs.aggregate(t=Sum("amount"))["t"] or 0)


def build_summary(user):
    today = timezone.localdate()
    this_month = month_start(today)
    last_month = add_months(this_month, -1)

    expenses = Expense.objects.filter(user=user)
    this_total = total(expenses.filter(date__gte=this_month))
    last_total = total(expenses.filter(date__gte=last_month, date__lt=this_month))

    # spending by category for the current month (pie chart)
    by_category = []
    rows = (
        expenses.filter(date__gte=this_month)
        .values("category__name", "category__color")
        .annotate(t=Sum("amount"))
        .order_by("-t")
    )
    for r in rows:
        by_category.append(
            {"name": r["category__name"], "color": r["category__color"], "total": float(r["t"])}
        )

    # last 6 months of totals (bar chart)
    monthly = []
    for i in range(5, -1, -1):
        start = add_months(this_month, -i)
        end = add_months(start, 1)
        monthly.append(
            {
                "month": start.strftime("%b %Y"),
                "total": total(expenses.filter(date__gte=start, date__lt=end)),
            }
        )

    subs = list(Subscription.objects.filter(user=user, is_active=True))
    monthly_subs = sum(float(s.monthly_cost) for s in subs)
    upcoming = [
        {
            "id": s.id,
            "name": s.name,
            "amount": float(s.amount),
            "next_billing_date": s.next_billing_date,
            "days_left": (s.next_billing_date - today).days,
        }
        for s in subs
        if (s.next_billing_date - today).days <= 14
    ]
    upcoming.sort(key=lambda s: s["next_billing_date"])

    # Fair comparison: this month so far vs the SAME NUMBER OF DAYS last month,
    # otherwise early in the month it always looks like we spent far less.
    last_month_days = calendar.monthrange(last_month.year, last_month.month)[1]
    same_day_last_month = last_month.replace(day=min(today.day, last_month_days))
    last_same_period = total(
        expenses.filter(date__gte=last_month, date__lte=same_day_last_month)
    )
    change = None
    if last_same_period > 0:
        change = round((this_total - last_same_period) / last_same_period * 100, 1)

    return {
        "this_month_total": this_total,
        "last_month_total": last_total,
        "change_percent": change,
        "expense_count": expenses.count(),
        "active_subscriptions": len(subs),
        "subscriptions_monthly": round(monthly_subs, 2),
        "subscriptions_yearly": round(monthly_subs * 12, 2),
        "anomaly_count": len(detect_anomalies(user)),
        "by_category": by_category,
        "monthly": monthly,
        "upcoming": upcoming[:5],
        "recent": [
            {
                "id": e.id,
                "title": e.title,
                "amount": float(e.amount),
                "date": e.date,
                "category": e.category.name,
                "category_color": e.category.color,
            }
            for e in expenses.select_related("category")[:6]
        ],
    }


# ------------------------------------------------------------------------------
# Demo data
# ------------------------------------------------------------------------------
# (category, [typical titles], low, high, chance of an expense on any given day)
DEMO_PATTERNS = [
    ("Food", ["Groceries", "Lunch", "Dinner out", "Fruit and vegetables", "Cafe"], 300, 1800, 0.55),
    ("Transport", ["Fuel", "Ride share", "Bus card top up"], 200, 1100, 0.30),
    ("Shopping", ["Clothes", "Home items", "Online order"], 1500, 5500, 0.08),
    ("Entertainment", ["Cinema", "Games", "Outing"], 500, 2500, 0.08),
    ("Health", ["Pharmacy", "Doctor visit"], 400, 2800, 0.05),
]


def seed_demo_data(user):
    """Fill an account with ~4 months of believable spending, a few spikes and subscriptions."""
    create_default_categories(user)
    cats = {c.name: c for c in Category.objects.filter(user=user)}
    rng = random.Random(42)  # fixed seed so the demo looks the same every time
    today = timezone.localdate()

    rows = []
    for days_ago in range(120, 0, -1):
        day = today - timedelta(days=days_ago)
        for cat, titles, low, high, chance in DEMO_PATTERNS:
            if rng.random() < chance:
                rows.append(
                    Expense(
                        user=user,
                        category=cats[cat],
                        title=rng.choice(titles),
                        amount=Decimal(rng.randrange(low, high, 10)),
                        date=day,
                    )
                )
        # electricity and internet bills once a month
        if day.day == 5:
            rows.append(Expense(user=user, category=cats["Bills"], title="Electricity bill",
                                amount=Decimal(rng.randrange(6000, 9500, 50)), date=day))
        if day.day == 8:
            rows.append(Expense(user=user, category=cats["Bills"], title="Internet bill",
                                amount=Decimal("3500"), date=day))
        if day.day == 10:
            rows.append(Expense(user=user, category=cats["Bills"], title="Mobile package",
                                amount=Decimal("1800"), date=day))

    # a few unusual expenses so the Alerts page has something to show
    spikes = [
        ("Food", "Family wedding dinner", 12500, 12),
        ("Shopping", "Laptop bag and shoes", 38000, 21),
        ("Transport", "Airport taxi both ways", 7400, 5),
    ]
    for cat, title, amount, days_ago in spikes:
        rows.append(Expense(user=user, category=cats[cat], title=title,
                            amount=Decimal(amount), date=today - timedelta(days=days_ago)))
    Expense.objects.bulk_create(rows)

    subs = [
        ("Netflix", 1100, "monthly", 3),
        ("Spotify", 450, "monthly", 9),
        ("YouTube Premium", 600, "monthly", 12),
        ("iCloud 200GB", 400, "monthly", 19),
        ("Gym membership", 5000, "monthly", 24),
        ("Domain renewal", 4500, "yearly", 70),
    ]
    Subscription.objects.bulk_create(
        [
            Subscription(user=user, name=n, amount=Decimal(a), billing_cycle=c,
                         next_billing_date=today + timedelta(days=d))
            for n, a, c, d in subs
        ]
    )
    return len(rows), len(subs)
