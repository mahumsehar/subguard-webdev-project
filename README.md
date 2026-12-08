# SubGuard

A personal finance tracker for expenses and subscriptions. It shows where your money goes, reminds you when subscriptions renew, and flags expenses that look unusually high.

Built for the Web Application Development course project.

**Stack:** React (Vite), React Router, CSS3, Fetch API, Recharts, Django, Django REST Framework, SQLite, Git and GitHub.

## Features

| Course requirement             | Where it is                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Login and register             | Token authentication, `tracker/views.py` and `src/context/AuthContext.jsx`                            |
| CRUD                           | Expenses, subscriptions, categories                                                                   |
| Form validation                | Browser side in each page, server side in `tracker/serializers.py`                                    |
| Error handling                 | `src/api/client.js`, toasts, error boxes, 404 page, delete confirmation, auto logout on expired token |
| Navigation routing             | React Router in `src/App.jsx`, protected routes                                                       |
| Responsive design              | `src/styles.css` (sidebar on desktop, bottom bar and card tables on phones)                           |
| API integration                | Every page talks to Django through Fetch                                                              |
| Database                       | SQLite through the Django ORM                                                                         |
| Charts and graphs (optional)   | Pie chart and bar chart on the dashboard                                                              |
| AI/ML style feature (optional) | Z-score unusual spending alerts, `detect_anomalies()` in `tracker/services.py`                        |

Extra touches: search and filters, "Mark paid" renewals, pause or resume subscriptions, demo data button.

## Run it

You need Python 3.10+ and Node 18+. Open two terminals.

**Terminal 1: backend**

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # Mac or Linux
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

The API runs at http://127.0.0.1:8000/api/

**Terminal 2: frontend**

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

Register an account, then press **Load demo data** on the empty dashboard to fill the app with sample data.

## Run the tests

```bash
cd backend
python manage.py test
```

## API endpoints

All endpoints except register and login need the header `Authorization: Token <token>`.

| Method             | URL                              | What it does                                                       |
| ------------------ | -------------------------------- | ------------------------------------------------------------------ |
| POST               | `/api/auth/register/`            | Create account, returns token                                      |
| POST               | `/api/auth/login/`               | Log in with username or email, returns token                       |
| POST               | `/api/auth/logout/`              | Delete the token                                                   |
| GET                | `/api/auth/me/`                  | Current user                                                       |
| GET, POST          | `/api/expenses/`                 | List (with `search`, `category`, `date_from`, `date_to`) or create |
| GET, PATCH, DELETE | `/api/expenses/<id>/`            | Read, update, delete                                               |
| GET, POST          | `/api/subscriptions/`            | List or create                                                     |
| GET, PATCH, DELETE | `/api/subscriptions/<id>/`       | Read, update, delete                                               |
| POST               | `/api/subscriptions/<id>/renew/` | Mark paid, moves the next billing date                             |
| GET, POST          | `/api/categories/`               | List or create                                                     |
| GET, PATCH, DELETE | `/api/categories/<id>/`          | Read, update, delete                                               |
| GET                | `/api/dashboard/`                | Totals and chart data                                              |
| GET                | `/api/anomalies/`                | Unusual expenses                                                   |
| POST               | `/api/demo/load/`                | Fill an empty account with demo data                               |
| POST               | `/api/demo/clear/`               | Remove all expenses and subscriptions                              |

## Project structure

```
subguard/
  backend/
    config/            settings.py, urls.py
    tracker/
      models.py        Category, Expense, Subscription
      serializers.py   validation rules
      views.py         API endpoints
      services.py      anomaly check, dashboard numbers, demo data
      urls.py          URL routes
      tests.py         16 automated tests
  frontend/
    src/
      api/client.js    Fetch wrapper
      context/         login state, toast messages
      components/      Layout, Modal, Field, ...
      pages/           Login, Register, Dashboard, Expenses, Subscriptions, Alerts, NotFound
      styles.css       all CSS
```

## Team

Mahum Sehar
281135927

Laiba Nadeem
271053488
