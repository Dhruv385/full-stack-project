import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/auth';
import { useAuth } from '../auth/AuthContext';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(getErrorMessage(error));
    }
  }

  if (!user) return null;

  return (
    <div className="portal">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark small">A</div>
          <div>
            <strong>Auth Demo</strong>
            <span>Administration</span>
          </div>
        </div>

        <p className="nav-heading">WORKSPACE</p>
        <nav className="side-nav" aria-label="Admin navigation">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}
          >
            <span className="nav-icon">⌂</span> Overview
          </NavLink>
          <NavLink
            to="/users"
            className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}
          >
            <span className="nav-icon">♙</span> Users
          </NavLink>
          <NavLink
            to="/roles"
            className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}
          >
            <span className="nav-icon">♧</span> Roles
          </NavLink>
          <NavLink
            to="/permissions"
            className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}
          >
            <span className="nav-icon">⚿</span> Permissions
          </NavLink>
        </nav>

        <div className="sidebar-bottom">
          <div className="account">
            <div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
            <div className="account-copy">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
          </div>
          <button type="button" className="logout-button" onClick={handleLogout}>
            Sign out
          </button>
          {logoutError && <p className="error compact" role="alert">{logoutError}</p>}
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <span>Administration</span>
          <span className="secure-label"><span className="online-dot" /> Admin session</span>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}
