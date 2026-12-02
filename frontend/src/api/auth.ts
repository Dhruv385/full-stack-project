import axios from 'axios';
import { api } from './client';

export type NotePermissions = {
  readNotes: boolean;
  createNotes: boolean;
  updateNotes: boolean;
  deleteNotes: boolean;
};

export type User = {
  id: string;
  name: string;
  email: string;
  profileImageUrl?: string | null;
  notePermissions?: NotePermissions;
};
export type Note = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export async function signup(name: string, email: string, password: string) {
  const { data } = await api.post<{ user: User }>('/auth/signup', { name, email, password });
  return data.user;
}

export async function login(email: string, password: string) {
  const { data } = await api.post<{ user: User }>('/auth/login', { email, password });
  return data.user;
}

export async function logout() {
  await api.post('/auth/logout');
}

export async function fetchMe() {
  const { data } = await api.get<{ user: User }>('/auth/me');
  return data.user;
}

export async function fetchProtectedData() {
  const { data } = await api.get<{ message: string; userId: string; serverTime: string }>(
    '/profile/data',
  );
  return data;
}

export async function requestPasswordReset(email: string){
  const {data} = await api.post<{message: string}>(
    '/auth/forgot-password', {email}
  )
  return data.message;
}

export async function resetPassword(token: string, password: string){
  const {data} = await api.post<{message: string}>(
    '/auth/reset-password',{token, password}
  )
  return data.message;
}

export async function updateProfile(profile: Partial<Pick<User, 'name' | 'email'>>) {
  const { data } = await api.patch<{ user: User }>('/profile', profile);
  return data.user;
}

export async function uploadProfileImage(file: File): Promise<User> {
  const { data: upload } = await api.post<{
    uploadUrl: string;
    key: string;
    contentType: string;
    cacheControl: string;
    expiresIn: number;
  }>('/profile/image/upload-url', { contentType: file.type });

  try {
    await axios.put(upload.uploadUrl, file, {
      headers: {
        'Content-Type': upload.contentType,
        'Cache-Control': upload.cacheControl,
      },
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (!error.response) {
        throw new Error(
          'Could not reach Amazon S3 to upload the image. Check the bucket CORS rule allows PUT from this frontend origin with Content-Type and Cache-Control headers.',
        );
      }
      throw new Error(
        `Amazon S3 rejected the image upload (HTTP ${error.response.status}). Check the upload URL and S3 bucket configuration.`,
      );
    }
    throw error;
  }

  const { data } = await api.post<{ user: User }>('/profile/image/complete', {
    key: upload.key,
  });
  return data.user;
}

export async function deleteProfileImage(): Promise<User> {
  const { data } = await api.delete<{ user: User }>('/profile/image');
  return data.user;
}

export async function fetchNotes(signal?: AbortSignal): Promise<Note[]> {
  const { data } = await api.get<{ notes: Note[] }>('/notes', { signal });
  return data.notes;
}

export async function createNote(
  title: string,
  body: string,
): Promise<Note> {
  const { data } = await api.post<{ note: Note }>('/notes', { title, body });
  return data.note;
}

export async function updateNote(
  id: string,
  changes: Pick<Note, 'title' | 'body'>,
): Promise<Note> {
  const { data } = await api.patch<{ note: Note }>(
    `/notes/${encodeURIComponent(id)}`,
    changes,
  );
  return data.note;
}

export async function deleteNote(id: string): Promise<void> {
  await api.delete(`/notes/${encodeURIComponent(id)}`);
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Is the backend running?';
    const message = error.response.data?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
