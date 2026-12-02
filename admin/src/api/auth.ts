import axios from 'axios';
import { api } from './client';

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  lastLoginAt: string | Date | null;
  status?: 'active' | 'inactive';
  isActive?: boolean;
  role: 'user' | 'admin';
  permissionRoleId?: string | null;
  notePermissions?: NotePermissions;
};

export type UserListResponse = {
  users: AdminUser[];
  total:number;
  page:number;
  limit: number;
};

export type NotePermissions = {
  readNotes: boolean;
  createNotes: boolean;
  updateNotes: boolean;
  deleteNotes: boolean;
};

export type PermissionRole = {
  id: string;
  name: string;
  permissions: NotePermissions;
  isDefault: boolean;
};

export async function fetchUsers(
  page: number,
  limit: number,
  search: string,
  signal?: AbortSignal,
): Promise<UserListResponse> {
  const { data } = await api.get<UserListResponse>('/admin/users', {
    params: { page, limit, search: search.trim() || undefined },
    signal,
  });
  return data;
}

export async function fetchAdminUser(id: string): Promise<AdminUser> {
  const { data } = await api.get<{ user: AdminUser }>(`/admin/users/${encodeURIComponent(id)}`);
  return data.user;
}

export async function updateAdminUserStatus(
  id: string,
  isActive: boolean,
): Promise<AdminUser> {
  const { data } = await api.patch<{ user: AdminUser }>(
    `/admin/users/${encodeURIComponent(id)}`,
    { isActive },
  );
  return data.user;
}

export async function fetchCurrentAdmin(): Promise<AdminUser> {
  const { data } = await api.get<{ user: AdminUser }>('/auth/me');
  await api.get('/admin/users?limit=1');
  return data.user;
}

export async function loginAdmin(email: string, password: string): Promise<AdminUser> {
  await api.post('/auth/login', { email, password });
  return fetchCurrentAdmin();
}

export async function logoutAdmin(): Promise<void> {
  await api.post('/auth/logout');
}

export async function fetchRoles(): Promise<PermissionRole[]> {
  const { data } = await api.get<{ roles: PermissionRole[] }>('/admin/roles');
  return data.roles;
}

export async function createRole(name: string): Promise<PermissionRole> {
  const { data } = await api.post<{ role: PermissionRole }>('/admin/roles', { name });
  return data.role;
}

export async function renameRole(id: string, name: string): Promise<PermissionRole> {
  const { data } = await api.patch<{ role: PermissionRole }>(
    `/admin/roles/${encodeURIComponent(id)}`,
    { name },
  );
  return data.role;
}

export async function deleteRole(id: string): Promise<void> {
  await api.delete(`/admin/roles/${encodeURIComponent(id)}`);
}

export async function updateRolePermissions(
  id: string,
  permissions: NotePermissions,
): Promise<PermissionRole> {
  const { data } = await api.patch<{ role: PermissionRole }>(
    `/admin/roles/${encodeURIComponent(id)}/permissions`,
    permissions,
  );
  return data.role;
}

export async function assignUserPermissionRole(
  userId: string,
  permissionRoleId: string,
): Promise<AdminUser> {
  const { data } = await api.patch<{ user: AdminUser }>(
    `/admin/users/${encodeURIComponent(userId)}/permission-role`,
    { permissionRoleId },
  );
  return data.user;
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Is the backend running?';
    const message = error.response.data?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  return 'Something went wrong. Please try again.';
}
