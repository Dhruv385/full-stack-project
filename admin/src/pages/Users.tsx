import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchAdminUser,
  fetchUsers,
  getErrorMessage,
  updateAdminUserStatus,
} from "../api/auth";
import type { AdminUser } from "../api/auth";

const PAGE_SIZE = 20;
function formatLastLogin(value: AdminUser['lastLoginAt']) {
  if (!value) return 'Never logged in';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getStatus(user: AdminUser) {
  if (user.status === 'active' || user.status === 'inactive') return user.status;
  if (typeof user.isActive === 'boolean') return user.isActive ? 'active' : 'inactive';
  return 'active';
}

export default function Users() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUsers() {
      setLoading(true);
      setError('');

      try {
        const result = await fetchUsers(page, PAGE_SIZE, search, controller.signal);
        const regularUsers = result.users.filter((user) => user.role !== 'admin');
        setUsers(regularUsers);
        setTotal(result.total - (result.users.length - regularUsers.length));
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadUsers();
    return () => controller.abort();
  }, [page, search, refreshKey]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function handleViewUser(id: string) {
    setOpenMenuId(null);
    setDetailsLoading(true);
    setError('');
    try {
      setSelectedUser(await fetchAdminUser(id));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleToggleStatus(user: AdminUser) {
    setOpenMenuId(null);
    setUpdatingUserId(user.id);
    setError('');
    try {
      const updatedUser = await updateAdminUserStatus(user.id, getStatus(user) !== 'active');
      setUsers((currentUsers) =>
        currentUsers.map((current) => current.id === user.id ? updatedUser : current),
      );
      if (selectedUser?.id === user.id) setSelectedUser(updatedUser);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUpdatingUserId(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE</p>
          <h1>Users</h1>
          <p className="subtle">Manage user accounts from the admin portal.</p>
        </div>
      </div>
      <section className="users-panel">
        <div className="users-toolbar">
          <div className="users-search">
            <label htmlFor="user-search">Search</label>
            <input
              id="user-search"
              type="search"
              placeholder="Search by name"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
            />
          </div>
          <button
            type="button"
            className="refresh-button"
            disabled={loading}
            onClick={() => setRefreshKey((current) => current + 1)}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Last login</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}>Loading users...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5}>No users found</td></tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{formatLastLogin(user.lastLoginAt)}</td>
                    <td>
                      <span className={`status-badge status-${getStatus(user)}`}>
                        {getStatus(user)}
                      </span>
                    </td>
                    <td className="action-cell">
                      <button
                        type="button"
                        className="action-menu-button"
                        aria-label={`Actions for ${user.name}`}
                        aria-haspopup="menu"
                        aria-expanded={openMenuId === user.id}
                        disabled={updatingUserId === user.id}
                        onClick={() => setOpenMenuId((current) => current === user.id ? null : user.id)}
                      >
                        <span aria-hidden="true">⋮</span>
                      </button>
                      {openMenuId === user.id && (
                        <div className="action-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleViewUser(user.id)}
                          >
                            View details
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => navigate('/roles')}
                          >
                            Assign role
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={getStatus(user) === 'active' ? 'danger-action' : ''}
                            onClick={() => void handleToggleStatus(user)}
                          >
                            {getStatus(user) === 'active' ? 'Deactivate user' : 'Activate user'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            </table>
        </div>
        <div className="pagination">
          <span>{total} user{total===1 ? '' : 's'}</span>
          <button type="button" disabled={loading || page<=1} onClick={() => setPage((current) => current-1)}>Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button
            type="button"
            disabled={loading || page >= totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </section>
      {(detailsLoading || selectedUser) && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !detailsLoading) setSelectedUser(null);
          }}
        >
          <section
            className="user-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-details-title"
          >
            <div className="modal-heading">
              <div>
                <p className="eyebrow">USER DETAILS</p>
                <h2 id="user-details-title">{detailsLoading ? 'Loading user…' : selectedUser?.name}</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close user details"
                disabled={detailsLoading}
                onClick={() => setSelectedUser(null)}
              >
                ×
              </button>
            </div>
            {selectedUser && (
              <dl className="user-details-list">
                <div><dt>Name</dt><dd>{selectedUser.name}</dd></div>
                <div><dt>Email</dt><dd>{selectedUser.email}</dd></div>
                <div><dt>User ID</dt><dd>{selectedUser.id}</dd></div>
                <div><dt>System role</dt><dd>{selectedUser.role}</dd></div>
                <div><dt>Status</dt><dd>{getStatus(selectedUser)}</dd></div>
                <div><dt>Last login</dt><dd>{formatLastLogin(selectedUser.lastLoginAt)}</dd></div>
              </dl>
            )}
          </section>
        </div>
      )}
    </>
  );
}
  