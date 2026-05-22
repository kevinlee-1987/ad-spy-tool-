import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import {
  listUsers, createUser, deleteUser, changeUserRole, resetPassword,
  listInvites, createInvite, deleteInvite,
  type AdminUser, type InviteCode,
} from '../api/admin';
import { useAuth } from '../hooks/useAuth';

export default function AdminPage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<'users' | 'invites'>('users');

  return (
    <div>
      <PageHeader
        title="账号管理"
        subtitle={currentUser ? `登录身份:${currentUser.email}(admin)` : ''}
      />
      <div className="flex gap-1 mb-4 border-b border-slate-200">
        {[
          { id: 'users', label: '用户' },
          { id: 'invites', label: '邀请码' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${
              tab === t.id ? 'border-brand-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'users' ? <UsersPanel currentUserId={currentUser?.id || ''} /> : <InvitesPanel />}
    </div>
  );
}

function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      setUsers(await listUsers());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function handleDelete(u: AdminUser) {
    if (!confirm(`确定删除用户「${u.email}」?\n会同时删 ${u.tasks_count} 任务 + ${u.ads_count} 广告 + 全部 tags/analyses(不可恢复)。`)) return;
    try {
      await deleteUser(u.id);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleRole(u: AdminUser) {
    const next = u.role === 'admin' ? 'user' : 'admin';
    if (!confirm(`确定把「${u.email}」改成 ${next}?`)) return;
    try {
      await changeUserRole(u.id, next);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleResetPwd(u: AdminUser) {
    const pwd = prompt(`重置「${u.email}」的密码(≥6 位):`);
    if (!pwd || pwd.length < 6) return;
    try {
      await resetPassword(u.id, pwd);
      alert(`已重置为:${pwd}\n请告诉用户用这个密码登录`);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs text-slate-500">共 <span className="tnum font-semibold text-slate-700">{users.length}</span> 个用户</span>
        <button
          onClick={() => setShowCreate(true)}
          className="px-3 py-1.5 bg-slate-900 text-white text-sm font-medium rounded hover:bg-slate-800"
        >
          + 新建用户
        </button>
      </div>

      {error && <div className="mb-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{error}</div>}

      <div className="bg-white border border-slate-200 rounded overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="text-left px-3 py-2 font-semibold">邮箱</th>
              <th className="text-left px-3 py-2 font-semibold">昵称</th>
              <th className="text-left px-3 py-2 font-semibold">角色</th>
              <th className="text-right px-3 py-2 font-semibold">任务</th>
              <th className="text-right px-3 py-2 font-semibold">广告</th>
              <th className="text-left px-3 py-2 font-semibold">创建</th>
              <th className="text-right px-3 py-2 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 text-slate-800">{u.email}{u.id === currentUserId && <span className="ml-1 text-[10px] text-blue-600">(你)</span>}</td>
                <td className="px-3 py-2 text-slate-600">{u.name || '-'}</td>
                <td className="px-3 py-2">
                  <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${u.role === 'admin' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                    {u.role}
                  </span>
                </td>
                <td className="px-3 py-2 text-right tnum text-slate-600">{u.tasks_count}</td>
                <td className="px-3 py-2 text-right tnum text-slate-600">{u.ads_count}</td>
                <td className="px-3 py-2 text-xs text-slate-500 tnum">{new Date(u.created_at).toLocaleString()}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => handleRole(u)} className="text-xs text-slate-600 hover:text-slate-900 mr-2">改角色</button>
                  <button onClick={() => handleResetPwd(u)} className="text-xs text-slate-600 hover:text-slate-900 mr-2">重置密码</button>
                  {u.id !== currentUserId && (
                    <button onClick={() => handleDelete(u)} className="text-xs text-rose-600 hover:text-rose-800">删除</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <div className="p-4 text-center text-sm text-slate-500">加载中...</div>}
      </div>

      {showCreate && <CreateUserModal onClose={() => { setShowCreate(false); refresh(); }} />}
    </div>
  );
}

function CreateUserModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'admin' | 'user'>('user');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createUser(email.trim(), password, name.trim() || undefined, role);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form onSubmit={submit} className="bg-white rounded-lg shadow-xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">新建用户</h2>
        <div className="space-y-3">
          <Field label="邮箱"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus className="w-full px-3 py-2 border border-slate-300 rounded text-sm" /></Field>
          <Field label="初始密码 (≥6 位)"><input type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono" /></Field>
          <Field label="昵称(可选)"><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded text-sm" /></Field>
          <Field label="角色">
            <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'user')} className="w-full px-3 py-2 border border-slate-300 rounded text-sm">
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
          </Field>
          {error && <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">{error}</div>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded text-sm">取消</button>
          <button type="submit" disabled={submitting} className="px-4 py-2 bg-slate-900 text-white rounded text-sm font-medium hover:bg-slate-800 disabled:bg-slate-300">
            {submitting ? '创建中...' : '创建'}
          </button>
        </div>
      </form>
    </div>
  );
}

function InvitesPanel() {
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      setInvites(await listInvites());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      await createInvite(note.trim() || undefined);
      setNote('');
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(code: string) {
    if (!confirm(`删除邀请码 ${code}?(已使用的删不掉)`)) return;
    try {
      await deleteInvite(code);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  function copy(code: string) {
    const url = `${location.origin}/signup?code=${encodeURIComponent(code)}`;
    navigator.clipboard.writeText(url);
    setCopied(code);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div>
      <div className="mb-3 p-3 bg-white border border-slate-200 rounded flex items-center gap-2 flex-wrap">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注(选填,如「给张三」)"
          className="flex-1 min-w-[200px] px-2 py-1.5 border border-slate-300 rounded text-sm"
        />
        <button
          onClick={handleCreate}
          disabled={creating}
          className="px-3 py-1.5 bg-slate-900 text-white text-sm font-medium rounded hover:bg-slate-800 disabled:bg-slate-300"
        >
          {creating ? '生成中...' : '+ 生成邀请码'}
        </button>
      </div>

      {error && <div className="mb-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{error}</div>}

      <div className="bg-white border border-slate-200 rounded overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="text-left px-3 py-2 font-semibold">邀请码</th>
              <th className="text-left px-3 py-2 font-semibold">备注</th>
              <th className="text-left px-3 py-2 font-semibold">状态</th>
              <th className="text-left px-3 py-2 font-semibold">生成时间</th>
              <th className="text-right px-3 py-2 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody>
            {invites.map((i) => (
              <tr key={i.code} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-slate-800">{i.code}</td>
                <td className="px-3 py-2 text-slate-600">{i.note || '-'}</td>
                <td className="px-3 py-2">
                  {i.used_by_email ? (
                    <span className="text-xs text-emerald-700">已用 · {i.used_by_email}</span>
                  ) : (
                    <span className="text-xs text-amber-700">未使用</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-slate-500 tnum">{new Date(i.created_at).toLocaleString()}</td>
                <td className="px-3 py-2 text-right">
                  {!i.used_by_email && (
                    <>
                      <button onClick={() => copy(i.code)} className="text-xs text-blue-600 hover:underline mr-2">
                        {copied === i.code ? '✓ 已复制链接' : '复制注册链接'}
                      </button>
                      <button onClick={() => handleDelete(i.code)} className="text-xs text-rose-600 hover:underline">删除</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <div className="p-4 text-center text-sm text-slate-500">加载中...</div>}
        {!loading && invites.length === 0 && <div className="p-4 text-center text-sm text-slate-500">还没有邀请码</div>}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      {children}
    </div>
  );
}
