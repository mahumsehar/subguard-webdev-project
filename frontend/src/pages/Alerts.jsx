import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Icon from "../components/Icon.jsx";
import { EmptyState, ErrorBox, Loading } from "../components/States.jsx";
import { api } from "../api/client.js";
import { fmtDate, money } from "../utils/format.js";

export default function Alerts() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    api
      .get("/anomalies/")
      .then(setItems)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Alerts</h1>
          <p className="muted">Expenses from the last 90 days that were much higher than usual.</p>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && !items && <Loading />}

      {items && items.length === 0 && (
        <EmptyState
          title="No unusual spending found"
          text="Alerts appear once a category has at least 5 expenses and one of them is far above normal."
        >
          <Link to="/expenses" className="btn btn-ghost">Go to expenses</Link>
        </EmptyState>
      )}

      {items && items.length > 0 && (
        <div className="alert-list">
          {items.map((a) => (
            <article key={a.id} className={`card alert-card sev-${a.severity}`}>
              <div className="alert-icon">
                <Icon name="alert" size={22} />
              </div>
              <div className="alert-body">
                <div className="alert-top">
                  <h3>{a.title}</h3>
                  <span className={`badge badge-${a.severity}`}>{a.severity === "high" ? "Very unusual" : "Unusual"}</span>
                </div>
                <p className="muted">
                  <span className="dot" style={{ background: a.category_color }} /> {a.category} · {fmtDate(a.date)}
                </p>
                <p>
                  You spent <strong>{money(a.amount)}</strong>. Your usual {a.category.toLowerCase()} expense is
                  about <strong>{money(a.usual_amount)}</strong>, so this is <strong>{a.times_usual}x</strong> higher.
                </p>
                <span className="muted small">Z-score: {a.z_score}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="card how">
        <h3>How are these found?</h3>
        <p className="muted">
          For each category, the app works out the average and the spread (standard deviation) of your
          other expenses. If a new expense is at least 2 standard deviations above that average, and at
          least 2 times the usual amount, it is flagged. This is called a Z-score check.
        </p>
      </section>
    </>
  );
}
