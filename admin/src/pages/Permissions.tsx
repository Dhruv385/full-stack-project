import { useEffect, useState } from 'react';
import {
  fetchRoles,
  getErrorMessage,
  updateRolePermissions,
  type NotePermissions,
  type PermissionRole,
} from '../api/auth';

const noPermissions: NotePermissions = {
  readNotes: false,
  createNotes: false,
  updateNotes: false,
  deleteNotes: false,
};

const permissionLabels: Array<{ key: keyof NotePermissions; label: string }> = [
  { key: 'readNotes', label: 'View notes' },
  { key: 'createNotes', label: 'Create notes' },
  { key: 'updateNotes', label: 'Edit notes' },
  { key: 'deleteNotes', label: 'Delete notes' },
];

export default function Permissions() {
  const [roles, setRoles] = useState<PermissionRole[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [draft, setDraft] = useState<NotePermissions>(noPermissions);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    async function loadRoles() {
      setLoading(true);
      setError('');
      try {
        const result = await fetchRoles();
        if (!active) return;
        setRoles(result);
        const selected = result[0];
        setSelectedRoleId(selected?.id ?? '');
        setDraft(selected?.permissions ?? noPermissions);
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRoles();
    return () => { active = false; };
  }, []);

  const selectedRole = roles.find((role) => role.id === selectedRoleId);

  function chooseRole(id: string) {
    const role = roles.find((item) => item.id === id);
    setSelectedRoleId(id);
    setDraft(role?.permissions ?? noPermissions);
    setError('');
    setSuccess('');
  }

  async function savePermissions() {
    if (!selectedRole) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await updateRolePermissions(selectedRole.id, draft);
      setRoles((current) => current.map((role) => role.id === updated.id ? updated : role));
      setDraft(updated.permissions);
      setSuccess(`Permissions saved for ${updated.name}.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE</p>
          <h1>Permissions</h1>
          <p className="subtle">Choose the actions each role can perform on notes.</p>
        </div>
      </div>

      <section className="users-panel role-editor">
        <div className="users-toolbar">
          <div className="users-search">
            <label htmlFor="permission-role">Role</label>
            <select
              id="permission-role"
              value={selectedRoleId}
              disabled={loading || roles.length === 0}
              onChange={(event) => chooseRole(event.target.value)}
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>{role.name}</option>
              ))}
            </select>
          </div>
        </div>

        {selectedRole && (
          <p className="subtle role-note">
            These permissions apply to every user assigned the <strong>{selectedRole.name}</strong> role.
          </p>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        {success && <p role="status" className="success-message">{success}</p>}

        {loading ? (
          <p>Loading roles...</p>
        ) : roles.length === 0 ? (
          <p>No roles found. Create a role on the Roles page first.</p>
        ) : (
          <div className="role-permission-list">
            {permissionLabels.map(({ key, label }) => (
              <label className="role-permission-row" key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
              </label>
            ))}
            <button
              type="button"
              className="save-permission-button role-save-button"
              disabled={saving}
              onClick={() => void savePermissions()}
            >
              {saving ? 'Saving…' : 'Save permissions'}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
