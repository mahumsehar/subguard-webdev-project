from django.contrib import admin

from .models import Category, Expense, Subscription

admin.site.register(Category)
admin.site.register(Expense)
admin.site.register(Subscription)
