import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import Icon from "../components/Icon.jsx";
import { EmptyState, ErrorBox, Loading } from "../components/States.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { api } from "../api/client.js";
import { dueLabel, fmtDate, money } from "../utils/format.js";

const tooltipStyle = {
  background: "#FFFFFF",
  border: "1px solid #E9E4ED",
  borderRadius: 12,
  color: "#292536",
  boxShadow: "0 8px 24px rgba(41, 37, 54, 0.12)",
};

function Stat({ label, value, note, tone }) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {note && <span className={`stat-note ${tone || ""}`}>{note}</span>}
    </div>
  );
}

export default function Dashboard() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError("");
    api
      .get("/dashboard/")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function loadDemo() {
    setBusy(true);
    try {
      const res = await api.post("/demo/load/");
      toast(res.detail);
      setData(null);
      load();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <Loading />;

  const isEmpty = data.expense_count === 0 && data.active_subscriptions === 0;
  if (isEmpty) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Dashboard</h1>
            <p className="muted">Your money at a glance.</p>
          </div>
        </div>
        <EmptyState
          title="Nothing tracked yet"
          text="Add your first expense or subscription, or load sample data to see how the dashboard looks."
        >
          <div className="row-actions center">
            <Link to="/expenses" className="btn btn-primary">
              Add an expense
            </Link>
            <button
              className="btn btn-ghost"
              onClick={loadDemo}
              disabled={busy}
            >
              {busy ? "Loading..." : "Load demo data"}
            </button>
          </div>
        </EmptyState>
      </>
    );
  }

  const change = data.change_percent;
  const changeNote =
    change === null
      ? "No data for the same days last month"
      : `${change > 0 ? "+" : ""}${change}% vs same days last month`;
  const changeTone = change === null ? "" : change > 0 ? "bad" : "good";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Your money at a glance.</p>
        </div>
      </div>

      <div className="stats">
        <Stat
          label="Spent this month"
          value={money(data.this_month_total)}
          note={changeNote}
          tone={changeTone}
        />
        <Stat
          label="Subscriptions per month"
          value={money(data.subscriptions_monthly)}
          note={`${data.active_subscriptions} active · ${money(data.subscriptions_yearly)} a year`}
        />
        <Stat label="Last month total" value={money(data.last_month_total)} />
        <Link to="/alerts" className="card stat stat-link">
          <span className="stat-label">Unusual expenses</span>
          <strong className="stat-value">{data.anomaly_count}</strong>
          <span className={`stat-note ${data.anomaly_count ? "bad" : "good"}`}>
            {data.anomaly_count ? "Review alerts" : "All looks normal"}
          </span>
        </Link>
      </div>

      <div className="grid-charts">
        <section className="card">
          <h3>Spending by category</h3>
          <p className="muted small">This month</p>
          {data.by_category.length === 0 ? (
            <p className="muted pad">No expenses this month yet.</p>
          ) : (
            <div className="pie-wrap">
              <div className="chart-box chart-pie">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.by_category}
                      dataKey="total"
                      nameKey="name"
                      innerRadius="58%"
                      outerRadius="92%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {data.by_category.map((c) => (
                        <Cell key={c.name} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => money(v)}
                      contentStyle={tooltipStyle}
                      itemStyle={{ color: "#292536" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="legend">
                {data.by_category.map((c) => (
                  <li key={c.name}>
                    <span className="dot" style={{ background: c.color }} />
                    <span>{c.name}</span>
                    <strong>{money(c.total)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card">
          <h3>Monthly spending</h3>
          <p className="muted small">Last 6 months</p>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.monthly}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="#E9E4ED" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: "#6E6678", fontSize: 12 }}
                  tickFormatter={(m) => m.split(" ")[0]}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#6E6678", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${Math.round(v / 1000)}k` : v
                  }
                />
                <Tooltip
                  formatter={(v) => money(v)}
                  cursor={{ fill: "rgba(103, 65, 165, 0.07)" }}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: "#292536" }}
                  labelStyle={{ color: "#6E6678" }}
                />
                <Bar
                  dataKey="total"
                  name="Spent"
                  fill="#A58AC7"
                  radius={[8, 8, 0, 0]}
                >
                  {/* the current month stands out in the brand colour */}
                  {data.monthly.map((m, i) => (
                    <Cell
                      key={m.month}
                      fill={
                        i === data.monthly.length - 1 ? "#6741A5" : "#A58AC7"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid-2 gap">
        <section className="card">
          <div className="card-head">
            <h3>Upcoming renewals</h3>
            <Link to="/subscriptions" className="link">
              View all
            </Link>
          </div>
          {data.upcoming.length === 0 ? (
            <p className="muted pad">Nothing due in the next 14 days.</p>
          ) : (
            <ul className="list">
              {data.upcoming.map((s) => (
                <li key={s.id}>
                  <div>
                    <strong>{s.name}</strong>
                    <span className="muted small">
                      {fmtDate(s.next_billing_date)}
                    </span>
                  </div>
                  <div className="right">
                    <strong>{money(s.amount)}</strong>
                    <span
                      className={`pill ${s.days_left <= 3 ? "pill-warn" : ""}`}
                    >
                      {dueLabel(s.days_left)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Recent expenses</h3>
            <Link to="/expenses" className="link">
              View all
            </Link>
          </div>
          <ul className="list">
            {data.recent.map((e) => (
              <li key={e.id}>
                <div>
                  <strong>{e.title}</strong>
                  <span className="muted small">
                    <span
                      className="dot"
                      style={{ background: e.category_color }}
                    />{" "}
                    {e.category} · {fmtDate(e.date)}
                  </span>
                </div>
                <strong>{money(e.amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
