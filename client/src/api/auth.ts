export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'user';
}

export async function getMe(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/me');
  if (res.status === 401) return null;
  if (!res.ok) throw new Error('auth check failed');
  return res.json();
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `登录失败 (${res.status})`);
  return body;
}

export async function signup(email: string, password: string, name?: string, inviteCode?: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name, invite_code: inviteCode }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `注册失败 (${res.status})`);
  return body;
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST' });
}
