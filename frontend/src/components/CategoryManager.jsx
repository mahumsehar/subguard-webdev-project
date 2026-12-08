import { useState } from "react";

import Field from "./Field.jsx";
import Icon from "./Icon.jsx";
import Modal from "./Modal.jsx";
import { api } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";

// Create, rename, recolour and delete categories
export default function CategoryManager({ categories, onChanged, onClose }) {
  const toast = useToast();
  const [editing, setEditing] = useState(null); // category being edited, or null for "new"
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6741A5");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function startEdit(cat) {
    setEditing(cat);
    setName(cat.name);
    setColor(cat.color);
    setError("");
  }

  function reset() {
    setEditing(null);
    setName("");
    setColor("#6741A5");
    setError("");
  }

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return setError("Category name is required.");
    setBusy(true);
    try {
      if (editing)
        await api.patch(`/categories/${editing.id}/`, { name, color });
      else await api.post("/categories/", { name, color });
      toast(editing ? "Category updated" : "Category added");
      reset();
      onChanged();
    } catch (err) {
      setError(err.fields.name || err.fields.color || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(cat) {
    try {
      await api.del(`/categories/${cat.id}/`);
      toast("Category deleted");
      if (editing?.id === cat.id) reset();
      onChanged();
    } catch (err) {
      toast(err.message, "error"); // e.g. "This category has 12 expense(s)..."
    }
  }

  return (
    <Modal title="Manage categories" onClose={onClose}>
      <ul className="cat-list">
        {categories.map((c) => (
          <li key={c.id}>
            <span className="dot dot-lg" style={{ background: c.color }} />
            <span className="cat-name">{c.name}</span>
            <span className="muted small">{c.expense_count} expenses</span>
            <button
              className="icon-btn"
              onClick={() => startEdit(c)}
              aria-label={`Edit ${c.name}`}
            >
              <Icon name="edit" size={16} />
            </button>
            <button
              className="icon-btn danger"
              onClick={() => remove(c)}
              aria-label={`Delete ${c.name}`}
            >
              <Icon name="trash" size={16} />
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={save} className="cat-form" noValidate>
        <h4>{editing ? `Edit "${editing.name}"` : "Add a category"}</h4>
        <div className="cat-row">
          <Field label="Name" error={error}>
            <input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Education"
            />
          </Field>
          <Field label="Color">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="color-input"
            />
          </Field>
        </div>
        <div className="modal-actions">
          {editing && (
            <button type="button" className="btn btn-ghost" onClick={reset}>
              Cancel edit
            </button>
          )}
          <button className="btn btn-primary" disabled={busy}>
            {editing ? "Save changes" : "Add category"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
