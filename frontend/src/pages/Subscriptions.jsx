import { useCallback, useEffect, useState } from "react";

import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Field from "../components/Field.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorBox, Loading } from "../components/States.jsx";
import { api } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { daysUntil, dueLabel, fmtDate, money, todayISO } from "../utils/format.js";

const CYCLES = { weekly: "week", monthly: "month", yearly: "year" };

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = "Name is required.";
  else if (f.name.length > 60) e.name = "Name is too long (max 60 characters).";
  if (f.amount === "") e.amount = "Amount is required.";
  else if (Number.isNaN(Number(f.amount)) || Number(f.amount) <= 0) e.amount = "Amount must be greater than 0.";
  if (!f.next_billing_date) e.next_billing_date = "Pick the next billing date.";
  return e;
}

function SubscriptionForm({ subscription, onSaved, onClose }) {
  const toast = useToast();
  const [form, setForm] = useState(
    subscription
      ? {
          name: subscription.name,
          amount: subscription.amount,
          billing_cycle: subscription.billing_cycle,
          next_billing_date: subscription.next_billing_date,
          is_active: subscription.is_active,
        }
      : { name: "", amount: "", billing_cycle: "monthly", next_billing_date: todayISO(), is_active: true }
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (e) =>
    setForm({ ...form, [e.target.name]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) return;

    setBusy(true);
    const body = { ...form, amount: Number(form.amount) };
    try {
      if (subscription) await api.patch(`/subscriptions/${subscription.id}/`, body);
      else await api.post("/subscriptions/", body);
      toast(subscription ? "Subscription updated" : "Subscription added");
      onSaved();
    } catch (err) {
      setErrors(err.fields || {});
      setFormError(Object.keys(err.fields || {}).length ? "" : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={subscription ? "Edit subscription" : "Add subscription"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-error" role="alert">{formError}</div>}
        <Field label="Name" error={errors.name}>
          <input name="name" value={form.name} onChange={update} placeholder="e.g. Netflix" autoFocus />
        </Field>
        <div className="grid-2">
          <Field label="Amount" error={errors.amount}>
            <input name="amount" type="number" step="0.01" min="0" value={form.amount} onChange={update} placeholder="0" />
          </Field>
          <Field label="Billed" error={errors.billing_cycle}>
            <select name="billing_cycle" value={form.billing_cycle} onChange={update}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </Field>
        </div>
        <Field label="Next billing date" error={errors.next_billing_date}>
          <input name="next_billing_date" type="date" value={form.next_billing_date} onChange={update} />
        </Field>
        <label className="check">
          <input type="checkbox" name="is_active" checked={form.is_active} onChange={update} />
          <span>Active (untick if you paused or cancelled it)</span>
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving..." : subscription ? "Save changes" : "Add subscription"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Subscriptions() {
  const toast = useToast();
  const [subs, setSubs] = useState(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null); // {type: "form"|"delete", sub?}

  const load = useCallback(() => {
    setError("");
    api
      .get("/subscriptions/")
      .then(setSubs)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function renew(sub) {
    try {
      await api.post(`/subscriptions/${sub.id}/renew/`);
      toast(`${sub.name} marked as paid`);
      load();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  async function togglePause(sub) {
    try {
      await api.patch(`/subscriptions/${sub.id}/`, { is_active: !sub.is_active });
      toast(sub.is_active ? `${sub.name} paused` : `${sub.name} resumed`);
      load();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  async function remove() {
    try {
      await api.del(`/subscriptions/${dialog.sub.id}/`);
      toast("Subscription deleted");
      setDialog(null);
      load();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  const active = (subs || []).filter((s) => s.is_active);
  const monthly = active.reduce((t, s) => t + Number(s.monthly_cost), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Subscriptions</h1>
          <p className="muted">Recurring payments and when they renew.</p>
        </div>
        <div className="row-actions">
          <button className="btn btn-primary" onClick={() => setDialog({ type: "form" })}>
            <Icon name="plus" /> Add subscription
          </button>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && !subs && <Loading />}

      {subs && subs.length === 0 && (
        <EmptyState title="No subscriptions yet" text="Add Netflix, Spotify, your gym or anything else that bills you regularly." />
      )}

      {subs && subs.length > 0 && (
        <>
          <div className="stats stats-3">
            <div className="card stat">
              <span className="stat-label">Active</span>
              <strong className="stat-value">{active.length}</strong>
            </div>
            <div className="card stat">
              <span className="stat-label">Cost per month</span>
              <strong className="stat-value">{money(monthly)}</strong>
            </div>
            <div className="card stat">
              <span className="stat-label">Cost per year</span>
              <strong className="stat-value">{money(monthly * 12)}</strong>
            </div>
          </div>

          <div className="sub-grid">
            {subs.map((s) => {
              const days = daysUntil(s.next_billing_date);
              const soon = s.is_active && days <= 3;
              return (
                <article key={s.id} className={`card sub-card${s.is_active ? "" : " paused"}`}>
                  <div className="sub-top">
                    <div className="sub-logo">{s.name.slice(0, 1).toUpperCase()}</div>
                    <div className="sub-title">
                      <h3>{s.name}</h3>
                      <span className="muted small">{s.is_active ? `Billed ${s.billing_cycle}` : "Paused"}</span>
                    </div>
                    <div className="sub-price">
                      <strong>{money(s.amount)}</strong>
                      <span className="muted small">/ {CYCLES[s.billing_cycle]}</span>
                    </div>
                  </div>

                  <div className="sub-mid">
                    <div>
                      <span className="muted small">Next payment</span>
                      <strong>{fmtDate(s.next_billing_date)}</strong>
                    </div>
                    {s.is_active && <span className={`pill ${soon ? "pill-warn" : ""}`}>{dueLabel(days)}</span>}
                  </div>
                  <div className="muted small">About {money(s.yearly_cost)} a year</div>

                  <div className="sub-actions">
                    {s.is_active && (
                      <button className="btn btn-ghost btn-sm" onClick={() => renew(s)}>
                        <Icon name="check" size={14} /> Mark paid
                      </button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => togglePause(s)}>
                      {s.is_active ? "Pause" : "Resume"}
                    </button>
                    <span className="spacer" />
                    <button className="icon-btn" onClick={() => setDialog({ type: "form", sub: s })} aria-label={`Edit ${s.name}`}>
                      <Icon name="edit" size={16} />
                    </button>
                    <button className="icon-btn danger" onClick={() => setDialog({ type: "delete", sub: s })} aria-label={`Delete ${s.name}`}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {dialog?.type === "form" && (
        <SubscriptionForm
          subscription={dialog.sub}
          onSaved={() => {
            setDialog(null);
            load();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "delete" && (
        <ConfirmDialog
          title="Delete subscription?"
          message={`"${dialog.sub.name}" will be removed permanently.`}
          onConfirm={remove}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
