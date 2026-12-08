import { NavLink, Outlet } from "react-router-dom";

import Icon from "./Icon.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const LINKS = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/expenses", label: "Expenses", icon: "receipt" },
  { to: "/subscriptions", label: "Subscriptions", icon: "repeat" },
  { to: "/alerts", label: "Alerts", icon: "alert" },
];

// The frame around every logged in page: sidebar on desktop, bottom bar on phones
export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="shield" size={20} />
          </span>
          <span className="brand-name">SubGuard</span>
        </div>

        <nav className="nav" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              <Icon name={l.icon} />
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="user-box">
          <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
          <div className="user-meta">
            <strong>{user.username}</strong>
            <span>{user.email}</span>
          </div>
          <button className="icon-btn" onClick={logout} title="Log out" aria-label="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
