import { useAuth } from '../auth/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Welcome back, {user.name}</h1>
          <p className="subtle">Your administration workspace is ready.</p>
        </div>
      </div>
      <section className="welcome-panel">
        <div className="welcome-icon">✓</div>
        <div>
          <h2>Admin portal setup complete</h2>
          <p>You are signed in with an administrator account. User management is the next section to build.</p>
        </div>
      </section>
      <section className="stat-grid" aria-label="Portal sections">
        <article className="stat-card">
          <span className="stat-label">PORTAL STATUS</span>
          <strong>Ready</strong>
          <span className="stat-note">Authenticated admin session</span>
        </article>
        <article className="stat-card">
          <span className="stat-label">NEXT SECTION</span>
          <strong>Users</strong>
          <span className="stat-note">User management</span>
        </article>
      </section>
    </>
  );
}
