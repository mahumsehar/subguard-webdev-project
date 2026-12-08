import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import AuthShell from "../components/AuthShell.jsx";
import Field from "../components/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Browser side checks. Django checks the same things again, so nobody can skip them.
function validate(f) {
  const e = {};
  if (f.username.trim().length < 3) e.username = "Username must be at least 3 characters.";
  else if (!/^[A-Za-z0-9_.]+$/.test(f.username.trim()))
    e.username = "Use only letters, numbers, dots and underscores.";
  if (!EMAIL.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (f.password.length < 8) e.password = "Password must be at least 8 characters.";
  else if (/^\d+$/.test(f.password)) e.password = "Password cannot be only numbers.";
  if (f.confirm_password !== f.password) e.confirm_password = "Passwords do not match.";
  return e;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm_password: "" });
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
    try {
      await register({ ...form, username: form.username.trim(), email: form.email.trim() });
      navigate("/", { replace: true });
    } catch (err) {
      setErrors(err.fields || {}); // show Django's messages under the right fields
      setFormError(Object.keys(err.fields || {}).length ? "" : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="It takes less than a minute.">
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-error" role="alert">{formError}</div>}
        <Field label="Username" error={errors.username}>
          <input name="username" value={form.username} onChange={update} autoComplete="username" autoFocus />
        </Field>
        <Field label="Email" error={errors.email}>
          <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" />
        </Field>
        <div className="grid-2">
          <Field label="Password" error={errors.password}>
            <input name="password" type="password" value={form.password} onChange={update} autoComplete="new-password" />
          </Field>
          <Field label="Confirm password" error={errors.confirm_password}>
            <input name="confirm_password" type="password" value={form.confirm_password} onChange={update} autoComplete="new-password" />
          </Field>
        </div>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthShell>
  );
}
