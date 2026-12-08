import { useCallback, useEffect, useState } from "react";

import CategoryManager from "../components/CategoryManager.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Field from "../components/Field.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorBox, Loading } from "../components/States.jsx";
import { api } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { fmtDate, money, todayISO } from "../utils/format.js";

const blankForm = (categories) => ({
  title: "",
  amount: "",
  date: todayISO(),
  category: categories[0]?.id ?? "",
  note: "",
});

// Browser side validation. Django repeats these checks on the server.
function validate(f) {
  const e = {};
  if (!f.title.trim()) e.title = "Title is required.";
  else if (f.title.length > 100) e.title = "Title is too long (max 100 characters).";
  if (f.amount === "") e.amount = "Amount is required.";
  else if (Number.isNaN(Number(f.amount)) || Number(f.amount) <= 0) e.amount = "Amount must be greater than 0.";
  if (!f.date) e.date = "Pick a date.";
  else if (f.date > todayISO()) e.date = "Date cannot be in the future.";
  if (!f.category) e.category = "Choose a category.";
  return e;
}

function ExpenseForm({ expense, categories, onSaved, onClose }) {
  const toast = useToast();
  const [form, setForm] = useState(
    expense
      ? { title: expense.title, amount: expense.amount, date: expense.date, category: expense.category, note: expense.note }
      : blankForm(categories)
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) return;

    setBusy(true);
    const body = { ...form, amount: Number(form.amount), category: Number(form.category) };
    try {
      if (expense) await api.patch(`/expenses/${expense.id}/`, body);
      else await api.post("/expenses/", body);
      toast(expense ? "Expense updated" : "Expense added");
      onSaved();
    } catch (err) {
      setErrors(err.fields || {});
      setFormError(Object.keys(err.fields || {}).length ? "" : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={expense ? "Edit expense" : "Add expense"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-error" role="alert">{formError}</div>}
        <Field label="Title" error={errors.title}>
          <input name="title" value={form.title} onChange={update} placeholder="e.g. Groceries" autoFocus />
        </Field>
        <div className="grid-2">
          <Field label="Amount" error={errors.amount}>
            <input name="amount" type="number" step="0.01" min="0" value={form.amount} onChange={update} placeholder="0" />
          </Field>
          <Field label="Date" error={errors.date}>
            <input name="date" type="date" max={todayISO()} value={form.date} onChange={update} />
          </Field>
        </div>
        <Field label="Category" error={errors.category}>
          <select name="category" value={form.category} onChange={update}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Note (optional)" error={errors.note}>
          <input name="note" value={form.note} onChange={update} maxLength={255} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving..." : expense ? "Save changes" : "Add expense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Expenses() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState(null);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ search: "", category: "", date_from: "", date_to: "" });
  const [dialog, setDialog] = useState(null); // {type: "form"|"delete"|"categories", expense?}

  const loadCategories = useCallback(() => {
    api.get("/categories/").then(setCategories).catch((e) => setError(e.message));
  }, []);

  const loadExpenses = useCallback(() => {
    setError("");
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => v && params.set(k, v));
    api
      .get(`/expenses/?${params}`)
      .then(setExpenses)
      .catch((e) => setError(e.message));
  }, [filters]);

  useEffect(loadCategories, [loadCategories]);

  // wait 300ms after typing stops so we do not call the API on every keystroke
  useEffect(() => {
    const t = setTimeout(loadExpenses, 300);
    return () => clearTimeout(t);
  }, [loadExpenses]);

  const setFilter = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  const hasFilters = Object.values(filters).some(Boolean);
  const total = (expenses || []).reduce((sum, e) => sum + Number(e.amount), 0);

  async function remove() {
    try {
      await api.del(`/expenses/${dialog.expense.id}/`);
      toast("Expense deleted");
      setDialog(null);
      loadExpenses();
      loadCategories();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  function saved() {
    setDialog(null);
    loadExpenses();
    loadCategories();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Expenses</h1>
          <p className="muted">Everything you have spent, in one place.</p>
        </div>
        <div className="row-actions">
          <button className="btn btn-ghost" onClick={() => setDialog({ type: "categories" })}>
            <Icon name="tag" /> Categories
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setDialog({ type: "form" })}
            disabled={categories.length === 0}
          >
            <Icon name="plus" /> Add expense
          </button>
        </div>
      </div>

      <div className="card filters">
        <div className="search">
          <Icon name="search" size={16} />
          <input name="search" placeholder="Search by title" value={filters.search} onChange={setFilter} aria-label="Search expenses" />
        </div>
        <select name="category" value={filters.category} onChange={setFilter} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input type="date" name="date_from" value={filters.date_from} onChange={setFilter} aria-label="From date" />
        <input type="date" name="date_to" value={filters.date_to} onChange={setFilter} aria-label="To date" />
        {hasFilters && (
          <button className="btn btn-ghost" onClick={() => setFilters({ search: "", category: "", date_from: "", date_to: "" })}>
            Clear
          </button>
        )}
      </div>

      {error && <ErrorBox message={error} onRetry={loadExpenses} />}
      {!error && !expenses && <Loading />}

      {expenses && expenses.length === 0 && (
        <EmptyState
          title={hasFilters ? "No expenses match your filters" : "No expenses yet"}
          text={hasFilters ? "Try a different search or clear the filters." : "Add your first expense to get started."}
        />
      )}

      {expenses && expenses.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Date</th>
                <th className="num">Amount</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td data-label="Title">
                    <strong>{e.title}</strong>
                    {e.note && <span className="muted small block">{e.note}</span>}
                  </td>
                  <td data-label="Category">
                    <span className="chip">
                      <span className="dot" style={{ background: e.category_color }} /> {e.category_name}
                    </span>
                  </td>
                  <td data-label="Date">{fmtDate(e.date)}</td>
                  <td data-label="Amount" className="num"><strong>{money(e.amount)}</strong></td>
                  <td className="actions">
                    <button className="icon-btn" onClick={() => setDialog({ type: "form", expense: e })} aria-label={`Edit ${e.title}`}>
                      <Icon name="edit" size={16} />
                    </button>
                    <button className="icon-btn danger" onClick={() => setDialog({ type: "delete", expense: e })} aria-label={`Delete ${e.title}`}>
                      <Icon name="trash" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="table-foot">
            {expenses.length} expense{expenses.length === 1 ? "" : "s"} · Total <strong>{money(total)}</strong>
          </div>
        </div>
      )}

      {dialog?.type === "form" && (
        <ExpenseForm expense={dialog.expense} categories={categories} onSaved={saved} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "delete" && (
        <ConfirmDialog
          title="Delete expense?"
          message={`"${dialog.expense.title}" (${money(dialog.expense.amount)}) will be removed permanently.`}
          onConfirm={remove}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "categories" && (
        <CategoryManager
          categories={categories}
          onChanged={() => {
            loadCategories();
            loadExpenses();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
