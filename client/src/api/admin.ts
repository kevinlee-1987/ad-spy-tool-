export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'user';
  created_at: number;
  tasks_count: number;
  ads_count: number;
}

export interface InviteCode {
  code: string;
  created_at: number;
  used_at: number | null;
  note: string | null;
  created_by_email: string | null;
  used_by_email: string | null;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export const listUsers = () => api<{ data: AdminUser[] }>('/api/admin/users').then((r) => r.data);
export const createUser = (email: string, password: string, name?: string, role: 'admin' | 'user' = 'user') =>
  api<AdminUser>('/api/admin/users', { method: 'POST', body: JSON.stringify({ email, password, name, role }) });
export const deleteUser = (id: string) =>
  api<{ ok: boolean }>(`/api/admin/users/${id}`, { method: 'DELETE' });
export const changeUserRole = (id: string, role: 'admin' | 'user') =>
  api<{ ok: boolean }>(`/api/admin/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) });
export const resetPassword = (id: string, password: string) =>
  api<{ ok: boolean }>(`/api/admin/users/${id}/password`, { method: 'PUT', body: JSON.stringify({ password }) });

export const listInvites = () => api<{ data: InviteCode[] }>('/api/admin/invites').then((r) => r.data);
export const createInvite = (note?: string) =>
  api<{ code: string; created_at: number; note: string | null }>('/api/admin/invites', { method: 'POST', body: JSON.stringify({ note }) });
export const deleteInvite = (code: string) =>
  api<{ ok: boolean }>(`/api/admin/invites/${code}`, { method: 'DELETE' });

export interface Announcement {
  id: string;
  message: string;
  level: 'info' | 'warning' | 'success';
  active: number;
  created_at: number;
}

export interface ErrorLog {
  id: number;
  user_email: string | null;
  message: string;
  stack: string | null;
  url: string | null;
  method: string | null;
  status: number;
  created_at: number;
}

export const listAnnouncements = () => api<{ data: Announcement[] }>('/api/admin/announcements').then((r) => r.data);
export const createAnnouncement = (message: string, level: 'info' | 'warning' | 'success' = 'info') =>
  api<{ id: string }>('/api/admin/announcements', { method: 'POST', body: JSON.stringify({ message, level }) });
export const setAnnouncementActive = (id: string, active: boolean) =>
  api<{ ok: boolean }>(`/api/admin/announcements/${id}/active`, { method: 'PUT', body: JSON.stringify({ active }) });
export const deleteAnnouncement = (id: string) =>
  api<{ ok: boolean }>(`/api/admin/announcements/${id}`, { method: 'DELETE' });

export const listErrors = () => api<{ data: ErrorLog[] }>('/api/admin/errors').then((r) => r.data);
export const clearOldErrors = () => api<{ deleted: number }>('/api/admin/errors', { method: 'DELETE' });

// 全用户都能用的:拉当前活跃公告
export async function getActiveAnnouncements(): Promise<Announcement[]> {
  const res = await fetch('/api/settings/announcements/active');
  if (!res.ok) return [];
  const body = await res.json();
  return body.data || [];
}
