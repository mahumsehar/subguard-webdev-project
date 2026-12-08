import Icon from "./Icon.jsx";

// Two column layout for Login and Register: pitch on the left, form on the right
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth">
      <section className="auth-pitch">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="shield" size={20} />
          </span>
          <span className="brand-name">SubGuard</span>
        </div>
        <h1>Know where your money goes before it surprises you.</h1>
        <ul className="pitch-list">
          <li><Icon name="repeat" /> Track every subscription and renewal date</li>
          <li><Icon name="trend" /> See monthly spending in clear charts</li>
          <li><Icon name="alert" /> Get flagged when an expense looks unusual</li>
        </ul>
      </section>

      <section className="auth-form">
        <div className="auth-card">
          <h2>{title}</h2>
          <p className="muted">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}
