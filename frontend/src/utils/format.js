export const CURRENCY = "Rs";

export const money = (n) => `${CURRENCY} ${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

// "2026-12-07" -> "7 Dec 2026"
export const fmtDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// Today in the user's own time zone as YYYY-MM-DD (toISOString would use UTC)
export function todayISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function daysUntil(iso) {
  const a = new Date(`${todayISO()}T00:00:00`);
  const b = new Date(`${iso}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

export function dueLabel(days) {
  if (days < 0) return `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `In ${days} days`;
}
