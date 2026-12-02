import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  assignUserPermissionRole,
  createRole,
  deleteRole,
  fetchRoles,
  fetchUsers,
  getErrorMessage,
  renameRole,
  type AdminUser,
  type PermissionRole,
} from '../api/auth';

const PAGE_SIZE = 20;

export default function Roles() {
  const [roles, setRoles] = useState<PermissionRole[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<Record<string, string>>({});
  const [roleName, setRoleName] = useState('');
  const [roleNameDrafts, setRoleNameDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [savingRoleName, setSavingRoleName] = useState<string | null>(null);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    async function loadPage() {
      setLoading(true);
      setError('');
      try {
        const [roleResult, userResult] = await Promise.all([
          fetchRoles(),
          fetchUsers(page, PAGE_SIZE, search),
        ]);
        if (!active) return;
        setRoles(roleResult);
        setRoleNameDrafts(Object.fromEntries(roleResult.map((role) => [role.id, role.name])));
        setUsers(userResult.users.filter((user) => user.role !== 'admin'));
        setTotal(userResult.total);
        setSelectedRoleIds(Object.fromEntries(
          userResult.users
            .filter((user) => user.role !== 'admin' && user.permissionRoleId)
            .map((user) => [user.id, user.permissionRoleId!]),
        ));
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPage();
    return () => { active = false; };
  }, [page, search]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function handleCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = roleName.trim();
    if (!name) return;
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      const role = await createRole(name);
      setRoles((current) => [...current, role].sort((a, b) => a.name.localeCompare(b.name)));
      setRoleNameDrafts((current) => ({ ...current, [role.id]: role.name }));
      setRoleName('');
      setSuccess(`Role "${role.name}" created. Configure its permissions on the Permissions page.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setCreating(false);
    }
  }

  async function handleAssign(user: AdminUser) {
    const permissionRoleId = selectedRoleIds[user.id];
    if (!permissionRoleId || permissionRoleId === user.permissionRoleId) return;
    setSavingRoleId(user.id);
    setError('');
    setSuccess('');
    try {
      const updated = await assignUserPermissionRole(user.id, permissionRoleId);
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSuccess(`Role assigned to ${user.name}.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSavingRoleId(null);
    }
  }

  async function handleRenameRole(role: PermissionRole) {
    const name = roleNameDrafts[role.id]?.trim();
    if (!name || name === role.name) return;
    setSavingRoleName(role.id);
    setError('');
    setSuccess('');
    try {
      const updated = await renameRole(role.id, name);
      setRoles((current) => current.map((item) => item.id === updated.id ? updated : item));
      setRoleNameDrafts((current) => ({ ...current, [updated.id]: updated.name }));
      setSuccess(`Role renamed to "${updated.name}".`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSavingRoleName(null);
    }
  }

  async function handleDeleteRole(role: PermissionRole) {
    if (role.isDefault || !window.confirm(`Delete the "${role.name}" role? This cannot be undone.`)) {
      return;
    }
    setDeletingRoleId(role.id);
    setError('');
    setSuccess('');
    try {
      await deleteRole(role.id);
      setRoles((current) => current.filter((item) => item.id !== role.id));
      setRoleNameDrafts((current) => {
        const next = { ...current };
        delete next[role.id];
        return next;
      });
      setSuccess(`Role "${role.name}" deleted.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setDeletingRoleId(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE</p>
          <h1>Roles</h1>
          <p className="subtle">Create reusable roles and assign them to users.</p>
        </div>
      </div>

      <section className="users-panel role-create-panel">
        <h2>Create a role</h2>
        <form className="role-create-form" onSubmit={(event) => void handleCreateRole(event)}>
          <label htmlFor="new-role-name">Role name</label>
          <input
            id="new-role-name"
            type="text"
            minLength={2}
            maxLength={40}
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            placeholder="e.g. Note Reviewer"
            required
          />
          <button type="submit" className="refresh-button" disabled={creating}>
            {creating ? 'Creating…' : 'Create role'}
          </button>
        </form>
      </section>

      <section className="users-panel role-assignment-panel">
        <div className="role-section-heading">
          <div>
            <h2>Manage roles</h2>
            <p className="subtle">Rename custom roles or delete roles that are not assigned to users.</p>
          </div>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {success && <p role="status" className="success-message">{success}</p>}
        {roles.length === 0 ? (
          <p>No roles found.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr><th>Role</th><th>Type</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {roles.map((role) => (
                  <tr key={role.id}>
                    <td>
                      <input
                        aria-label={`Name for ${role.name}`}
                        value={roleNameDrafts[role.id] ?? role.name}
                        maxLength={40}
                        minLength={2}
                        disabled={role.isDefault || savingRoleName === role.id}
                        onChange={(event) => setRoleNameDrafts((current) => ({
                          ...current,
                          [role.id]: event.target.value,
                        }))}
                      />
                    </td>
                    <td>{role.isDefault ? 'Default' : 'Custom'}</td>
                    <td>
                      <div className="role-row-actions">
                        <button
                          type="button"
                          className="save-permission-button"
                          disabled={
                            role.isDefault ||
                            savingRoleName === role.id ||
                            deletingRoleId === role.id ||
                            !roleNameDrafts[role.id]?.trim() ||
                            roleNameDrafts[role.id]?.trim() === role.name
                          }
                          onClick={() => void handleRenameRole(role)}
                        >
                          {savingRoleName === role.id ? 'Saving…' : 'Rename'}
                        </button>
                        <button
                          type="button"
                          className="save-permission-button danger-button"
                          disabled={role.isDefault || deletingRoleId === role.id || savingRoleName === role.id}
                          onClick={() => void handleDeleteRole(role)}
                        >
                          {deletingRoleId === role.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="users-panel role-assignment-panel">
        <div className="page-heading role-section-heading">
          <div>
            <h2>Assign roles</h2>
            <p className="subtle">Each user receives the permissions configured for their selected role.</p>
          </div>
          <div className="users-search">
            <label htmlFor="role-user-search">Search users</label>
            <input
              id="role-user-search"
              type="search"
              placeholder="Search by name"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
            />
          </div>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {success && <p role="status" className="success-message">{success}</p>}

        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>User</th><th>Email</th><th>Assigned role</th><th>Action</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4}>Loading users...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={4}>No users found</td></tr>
              ) : users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>
                    <select
                      aria-label={`Role for ${user.name}`}
                      value={selectedRoleIds[user.id] ?? ''}
                      onChange={(event) =>
                        setSelectedRoleIds((current) => ({
                          ...current,
                          [user.id]: event.target.value,
                        }))
                      }
                    >
                      <option value="" disabled>Select a role</option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>{role.name}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="save-permission-button"
                      disabled={
                        savingRoleId === user.id ||
                        !selectedRoleIds[user.id] ||
                        selectedRoleIds[user.id] === user.permissionRoleId
                      }
                      onClick={() => void handleAssign(user)}
                    >
                      {savingRoleId === user.id ? 'Saving…' : 'Save'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>{total} user{total === 1 ? '' : 's'}</span>
          <button type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span>Page {page} of {totalPages}</span>
          <button type="button" disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>
            Next
          </button>
        </div>
      </section>
    </>
  );
}
