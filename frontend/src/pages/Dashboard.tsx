import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createNote,
  deleteNote,
  fetchNotes,
  getErrorMessage,
  updateNote,
} from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { useUserStore } from '../auth/userStore';
import type { Note } from '../api/auth';
import { useToast } from '../components/ToastContext';

type Section = 'home' | 'profile';
type Theme = 'light' | 'dark';

const noteSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100, 'Title must be 100 characters or fewer'),
  body: z.string().max(2000, 'Details must be 2000 characters or fewer'),
});

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
});

type NoteFormValues = z.infer<typeof noteSchema>;
type ProfileFormValues = z.infer<typeof profileSchema>;

function getInitialTheme(): Theme {
  const savedTheme = window.localStorage.getItem('notespace-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function Dashboard() {
  const { logout, refreshUser, updateProfile, updateProfileImage, deleteProfileImage } = useAuth();
  const user = useUserStore((state) => state.user);
  const canReadNotes = user?.notePermissions?.readNotes ?? false;
  const canCreateNotes = user?.notePermissions?.createNotes ?? false;
  const canUpdateNotes = user?.notePermissions?.updateNotes ?? false;
  const canDeleteNotes = user?.notePermissions?.deleteNotes ?? false;
  const toast = useToast();
  const [section, setSection] = useState<Section>('home');
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [notes, setNotes] = useState<Note[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [refreshingPermissions, setRefreshingPermissions] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deletingImage, setDeletingImage] = useState(false);
  const [failedProfileImageUrl, setFailedProfileImageUrl] = useState<string | null>(null);
  const profileImageInput = useRef<HTMLInputElement>(null);
  const {
    register: registerNote,
    handleSubmit: handleNoteSubmit,
    reset: resetNote,
    setError: setNoteError,
    clearErrors: clearNoteErrors,
    formState: { errors: noteErrors, isSubmitting: noteSubmitting },
  } = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { title: '', body: '' },
  });
  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    setError: setProfileError,
    clearErrors: clearProfileErrors,
    formState: { errors: profileErrors, isSubmitting: profileSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', email: '' },
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('notespace-theme', theme);
  }, [theme]);

  useEffect(() => {
    resetProfile({
      name: user?.name ?? '',
      email: user?.email ?? '',
    });
  }, [user?.name, user?.email, resetProfile]);

  useEffect(() => {
    setFailedProfileImageUrl(null);
  }, [user?.profileImageUrl]);

  useEffect(() => {
    if (!canReadNotes) {
      setNotes([]);
      setNotesLoading(false);
      return;
    }

    setNotesLoading(true);
    const controller = new AbortController();

    fetchNotes(controller.signal)
      .then(setNotes)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setNotesLoading(false);
      });

    return () => controller.abort();
  }, [canReadNotes]);

  function clearFeedback() {
    setError('');
  }

  async function handleRefreshPermissions() {
    setRefreshingPermissions(true);
    clearFeedback();

    try {
      await refreshUser();
      toast.success('Your permissions have been refreshed.');
    } catch (refreshError) {
      setError(getErrorMessage(refreshError));
    } finally {
      setRefreshingPermissions(false);
    }
  }

  function openCreateNote() {
    if (!canCreateNotes) return;
    clearFeedback();
    setEditingNoteId(null);
    resetNote({ title: '', body: '' });
    clearNoteErrors();
    setNoteEditorOpen(true);
  }

  function openEditNote(note: Note) {
    if (!canUpdateNotes) return;
    clearFeedback();
    setEditingNoteId(note.id);
    resetNote({ title: note.title, body: note.body });
    clearNoteErrors();
    setNoteEditorOpen(true);
  }

  function closeNoteEditor() {
    if (noteSubmitting) return;
    resetNoteEditor();
  }

  function resetNoteEditor() {
    setNoteEditorOpen(false);
    setEditingNoteId(null);
    resetNote({ title: '', body: '' });
    clearNoteErrors();
  }

  async function saveProfile(values: ProfileFormValues) {
    setError('');
    clearProfileErrors('root');

    try {
      await updateProfile(values);
      toast.success('Profile updated.');
    } catch (err) {
      setProfileError('root', { message: getErrorMessage(err) });
    }
  }

  async function handleProfileImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setProfileError('root', { message: 'Choose a PNG, JPEG, GIF, or WebP image.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('root', { message: 'The image must be 5 MB or smaller.' });
      return;
    }

    clearProfileErrors('root');
    setUploadingImage(true);
    try {
      await updateProfileImage(file);
      toast.success('Profile photo updated.');
    } catch (uploadError) {
      setProfileError('root', { message: getErrorMessage(uploadError) });
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleDeleteProfileImage() {
    clearProfileErrors('root');
    setDeletingImage(true);
    try {
      await deleteProfileImage();
      toast.success('Profile photo deleted.');
    } catch (deleteError) {
      setProfileError('root', { message: getErrorMessage(deleteError) });
    } finally {
      setDeletingImage(false);
    }
  }

  async function saveNote(values: NoteFormValues) {
    clearFeedback();
    clearNoteErrors('root');

    if (editingNoteId && !canUpdateNotes) {
      setNoteError('root', { message: 'You do not have permission to update notes.' });
      return;
    }

    if (!editingNoteId && !canCreateNotes) {
      setNoteError('root', { message: 'You do not have permission to create notes.' });
      return;
    }

    try {
      if (editingNoteId) {
        const note = await updateNote(editingNoteId, {
          title: values.title,
          body: values.body.trim(),
        });
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? note : item)),
        );
        toast.success('Note updated.');
      } else {
        const note = await createNote(values.title, values.body.trim());
        setNotes((current) => [note, ...current]);
        toast.success('Note created.');
      }
      resetNoteEditor();
    } catch (err) {
      setNoteError('root', { message: getErrorMessage(err) });
    }
  }

  async function handleDeleteNote(id: string) {
    if (!canDeleteNotes) {
      setError('You do not have permission to delete notes.');
      return;
    }

    clearFeedback();
    setDeletingNoteId(id);
    try {
      await deleteNote(id);
      setNotes((current) => current.filter((note) => note.id !== id));
      toast.success('Note deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeletingNoteId(null);
    }
  }

  async function handleLogout() {
    clearFeedback();
    try {
      await logout();
      toast.success('You have been signed out.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <a
          className="dashboard-brand"
          href="/dashboard"
          onClick={(event) => {
            event.preventDefault();
            clearFeedback();
            setSection('home');
          }}
        >
          NoteSpace
        </a>
        <nav className="navbar" aria-label="Main navigation">
          <button
            type="button"
            aria-pressed={section === 'home'}
            onClick={() => {
              clearFeedback();
              setSection('home');
            }}
          >
            Home
          </button>
          <button
            type="button"
            aria-pressed={section === 'profile'}
            onClick={() => {
              clearFeedback();
              setSection('profile');
            }}
          >
            Profile
          </button>
          <button
            type="button"
            className="theme-toggle"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
          >
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </nav>
      </header>
      {section === 'home' && (
        <section className="notes-page">
          <div className="notes-heading">
            <div>
              <p className="eyebrow">YOUR WORKSPACE</p>
              <h1>Welcome, {user?.name}</h1>
              <p className="subtle">Keep your thoughts organized in one place.</p>
            </div>
            <button
              type="button"
              className="create-note-button"
              onClick={openCreateNote}
              disabled={!canCreateNotes}
            >
              <span aria-hidden="true">+</span> Create note
            </button>
          </div>
          {!canCreateNotes && (
            <div className="permission-notice" role="status">
              <p>
                You don’t currently have permission to create notes. Ask an
                administrator to enable this permission for your account.
              </p>
              <button
                type="button"
                className="secondary"
                onClick={() => void handleRefreshPermissions()}
                disabled={refreshingPermissions}
              >
                {refreshingPermissions ? 'Refreshing…' : 'Refresh permissions'}
              </button>
            </div>
          )}

          {!canReadNotes ? (
            <div className="permission-notice" role="status">
              <p>You do not currently have permission to view notes. Ask an administrator to update your role.</p>
              <button
                type="button"
                className="secondary"
                onClick={() => void handleRefreshPermissions()}
                disabled={refreshingPermissions}
              >
                {refreshingPermissions ? 'Refreshing…' : 'Refresh permissions'}
              </button>
            </div>
          ) : (
            <>
          <div className="notes-section-heading">
            <h2>Your notes</h2>
            <div className="notes-section-actions">
              <span>{notes.length} {notes.length === 1 ? 'note' : 'notes'}</span>
              <button
                type="button"
                className="secondary"
                onClick={() => void handleRefreshPermissions()}
                disabled={refreshingPermissions}
              >
                {refreshingPermissions ? 'Refreshing…' : 'Refresh permissions'}
              </button>
            </div>
          </div>
          {notesLoading ? (
            <p className="status">Loading your notes…</p>
          ) : notes.length === 0 ? (
            <div className="notes-empty">
              <span className="notes-empty-icon" aria-hidden="true">✎</span>
              <h3>No notes yet</h3>
              <p>Create a note to capture an idea, reminder, or anything you want to keep.</p>
              <button
                type="button"
                onClick={openCreateNote}
                disabled={!canCreateNotes}
              >
                Create your first note
              </button>
            </div>
          ) : (
            <div className="notes-grid">
              {notes.map((note) => (
                <article className="note-card" key={note.id}>
                  <div className="note-card-copy">
                    <h3>{note.title}</h3>
                    <p>{note.body || 'No additional details.'}</p>
                  </div>
                  <div className="note-card-footer">
                    <time dateTime={note.updatedAt}>
                      Updated {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(note.updatedAt))}
                    </time>
                    <div className="note-actions">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => openEditNote(note)}
                        disabled={!canUpdateNotes}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="secondary danger-button"
                        disabled={!canDeleteNotes || deletingNoteId === note.id}
                        onClick={() => void handleDeleteNote(note.id)}
                      >
                        {deletingNoteId === note.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
            </>
          )}

          {error && <p role="alert" className="error">{error}</p>}

          {noteEditorOpen && (
            <div
              className="note-dialog-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) closeNoteEditor();
              }}
            >
              <section
                className="note-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="note-dialog-title"
              >
                <div className="note-dialog-heading">
                  <div>
                    <p className="eyebrow">{editingNoteId ? 'UPDATE YOUR IDEA' : 'NEW NOTE'}</p>
                    <h2 id="note-dialog-title">{editingNoteId ? 'Edit note' : 'Create a note'}</h2>
                  </div>
                  <button
                    type="button"
                    className="dialog-close"
                    aria-label="Close"
                    onClick={closeNoteEditor}
                    disabled={noteSubmitting}
                  >
                    ×
                  </button>
                </div>
                <form onSubmit={handleNoteSubmit(saveNote)}>
                  <label htmlFor="note-title">Title</label>
                  <input
                    {...registerNote('title')}
                    id="note-title"
                    maxLength={100}
                    placeholder="Give your note a title"
                    autoFocus
                    aria-invalid={Boolean(noteErrors.title)}
                  />
                  {noteErrors.title && (
                    <p role="alert" className="error">{noteErrors.title.message}</p>
                  )}
                  <label htmlFor="note-body">Details</label>
                  <textarea
                    {...registerNote('body')}
                    id="note-body"
                    rows={6}
                    maxLength={2000}
                    placeholder="Write something to remember…"
                    aria-invalid={Boolean(noteErrors.body)}
                  />
                  {noteErrors.body && (
                    <p role="alert" className="error">{noteErrors.body.message}</p>
                  )}
                  {noteErrors.root && (
                    <p role="alert" className="error">{noteErrors.root.message}</p>
                  )}
                  <div className="note-dialog-actions">
                    <button type="button" className="secondary" onClick={closeNoteEditor} disabled={noteSubmitting}>
                      Cancel
                    </button>
                    <button type="submit" disabled={noteSubmitting}>
                      {noteSubmitting ? 'Saving…' : editingNoteId ? 'Save changes' : 'Create note'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </section>
      )}
      {section === 'profile' && (
        <section className="card profile-card">
          <h1>Profile</h1>
          <div className="profile-image-section">
            <div className="profile-avatar" aria-label="Profile photo">
              {user?.profileImageUrl && failedProfileImageUrl !== user.profileImageUrl ? (
                <img
                  src={user.profileImageUrl}
                  alt={`${user.name}'s profile`}
                  onError={() => {
                    const failedUrl = user.profileImageUrl;
                    setFailedProfileImageUrl(failedUrl ?? null);
                    void refreshUser().catch((refreshError: unknown) => {
                      setProfileError('root', { message: getErrorMessage(refreshError) });
                    });
                  }}
                />
              ) : (
                <span aria-hidden="true">{user?.name.slice(0, 1).toUpperCase() ?? '?'}</span>
              )}
            </div>
            <div className="profile-image-controls">
              <strong>Profile photo</strong>
              <p className="hint">PNG, JPEG, GIF, or WebP. Maximum file size 5 MB.</p>
              <input
                ref={profileImageInput}
                className="profile-image-input"
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                aria-label="Choose a profile photo"
                onChange={(event) => void handleProfileImageChange(event)}
              />
              <button
                type="button"
                className="secondary profile-image-button"
                disabled={uploadingImage || deletingImage}
                onClick={() => profileImageInput.current?.click()}
              >
                {uploadingImage ? 'Uploading…' : user?.profileImageUrl ? 'Change photo' : 'Upload photo'}
              </button>
              {user?.profileImageUrl && (
                <button
                  type="button"
                  className="secondary profile-image-button danger-button"
                  disabled={uploadingImage || deletingImage}
                  onClick={() => void handleDeleteProfileImage()}
                >
                  {deletingImage ? 'Deleting…' : 'Delete photo'}
                </button>
              )}
            </div>
          </div>
          <p className="hint">Update your account details or sign out.</p>
          <form onSubmit={handleProfileSubmit(saveProfile)}>
            <label htmlFor="profile-name">Name</label>
            <input
              {...registerProfile('name')}
              id="profile-name"
              type="text"
              aria-invalid={Boolean(profileErrors.name)}
            />
            {profileErrors.name && (
              <p role="alert" className="error">{profileErrors.name.message}</p>
            )}

            <label htmlFor="profile-email">Email</label>
            <input
              {...registerProfile('email')}
              id="profile-email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(profileErrors.email)}
            />
            {profileErrors.email && (
              <p role="alert" className="error">{profileErrors.email.message}</p>
            )}

            {profileErrors.root && (
              <p role="alert" className="error">{profileErrors.root.message}</p>
            )}

            <button type="submit" disabled={profileSubmitting}>
              {profileSubmitting ? 'Saving…' : 'Save profile'}
            </button>
          </form>
          <button type="button" className="secondary" onClick={() => void handleLogout()}>
            Log out
          </button>

          {error && <p role="alert" className="error">{error}</p>}
        </section>
      )}
    </main>
  );
}
