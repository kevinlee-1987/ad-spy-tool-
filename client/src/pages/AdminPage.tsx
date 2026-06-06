import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import {
  listUsers, createUser, deleteUser, changeUserRole, resetPassword,
  listInvites, createInvite, deleteInvite,
  listAnnouncements, createAnnouncement, setAnnouncementActive, deleteAnnouncement,
  listErrors, clearOldErrors,
  listTrialRequests, markTrialRequestDone, deleteTrialRequest,
  type AdminUser, type InviteCode, type Announcement, type ErrorLog, type TrialRequest,
} from '../api/admin';
import { useAuth } from '../hooks/useAuth';

export default function AdminPage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<'users' | 'invites' | 'trials' | 'announcements' | 'errors'>('users');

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
          { id: 'trials', label: '试用申请' },
          { id: 'announcements', label: '公告' },
          { id: 'errors', label: '错误日志' },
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
      {tab === 'users' && <UsersPanel currentUserId={currentUser?.id || ''} />}
      {tab === 'invites' && <InvitesPanel />}
      {tab === 'trials' && <TrialsPanel />}
      {tab === 'announcements' && <AnnouncementsPanel />}
      {tab === 'errors' && <ErrorsPanel />}
    </div>
  );
}

function AnnouncementsPanel() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [msg, setMsg] = useState('');
  const [level, setLevel] = useState<'info' | 'warning' | 'success'>('info');
  const [creating, setCreating] = useState(false);

  async function refresh() { try { setItems(await listAnnouncements()); } catch {} }
  useEffect(() => { refresh(); }, []);

  async function create() {
    if (!msg.trim()) return;
    setCreating(true);
    try { await createAnnouncement(msg.trim(), level); setMsg(''); await refresh(); }
    catch (e) { alert(e instanceof Error ? e.message : String(e)); }
    finally { setCreating(false); }
  }

  return (
    <div>
      <div className="mb-3 p-3 bg-white border border-slate-200 rounded space-y-2">
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="公告内容" rows={2} className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm" />
        <div className="flex items-center gap-2">
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="px-2 py-1.5 border border-slate-300 rounded text-sm">
            <option value="info">info(蓝)</option>
            <option value="warning">warning(橙)</option>
            <option value="success">success(绿)</option>
          </select>
          <button onClick={create} disabled={creating || !msg.trim()} className="ml-auto px-3 py-1.5 bg-slate-900 text-white text-sm rounded hover:bg-slate-800 disabled:bg-slate-300">
            {creating ? '发布中...' : '+ 发布公告'}
          </button>
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded overflow-hidden">
        {items.length === 0 ? (
          <div className="p-4 text-center text-sm text-slate-500">没有公告</div>
        ) : items.map((a) => (
          <div key={a.id} className="border-t border-slate-100 first:border-t-0 px-3 py-2 flex items-center gap-3">
            <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${a.level === 'warning' ? 'bg-amber-100 text-amber-800' : a.level === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>{a.level}</span>
            <span className="flex-1 text-sm text-slate-800">{a.message}</span>
            <span className="text-xs text-slate-400 tnum">{new Date(a.created_at).toLocaleString()}</span>
            <button
              onClick={async () => { try { await setAnnouncementActive(a.id, !a.active); refresh(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); } }}
              className="text-xs text-slate-600 hover:text-slate-900"
            >{a.active ? '隐藏' : '激活'}</button>
            <button onClick={async () => { if (confirm('删除?')) { try { await deleteAnnouncement(a.id); refresh(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); } } }} className="text-xs text-rose-600 hover:text-rose-800">删除</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ErrorsPanel() {
  const [items, setItems] = useState<ErrorLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);

  async function refresh() { setLoading(true); try { setItems(await listErrors()); } finally { setLoading(false); } }
  useEffect(() => { refresh(); }, []);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
        <span>近 100 条 5xx 错误</span>
        <button
          onClick={async () => { if (confirm('清理 7 天前的错误日志?')) { try { await clearOldErrors(); refresh(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); } } }}
          className="text-slate-600 hover:text-slate-900"
        >清理 7 天前</button>
      </div>
      {loading ? <div className="p-4 text-sm text-slate-500">加载中...</div> : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded p-6 text-center text-sm text-emerald-700">✓ 暂无 5xx 错误</div>
      ) : (
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          {items.map((e) => (
            <div key={e.id} className="border-t border-slate-100 first:border-t-0">
              <div onClick={() => setExpanded(expanded === e.id ? null : e.id)} className="px-3 py-2 flex items-center gap-3 cursor-pointer hover:bg-slate-50 text-sm">
                <span className="px-1.5 py-0.5 text-[10px] font-mono bg-rose-100 text-rose-700 rounded">{e.status}</span>
                <span className="text-slate-600 text-xs font-mono">{e.method}</span>
                <span className="flex-1 truncate text-slate-700">{e.message}</span>
                <span className="text-xs text-slate-400 tnum">{new Date(e.created_at).toLocaleString()}</span>
              </div>
              {expanded === e.id && (
                <div className="bg-slate-50 px-3 py-2 border-t border-slate-100 text-xs">
                  <div className="text-slate-600 mb-1">URL: <span className="font-mono">{e.url}</span></div>
                  <div className="text-slate-600 mb-1">User: {e.user_email || 'anonymous'}</div>
                  {e.stack && <pre className="bg-slate-900 text-slate-100 p-2 rounded overflow-auto max-h-48 text-[10px]">{e.stack}</pre>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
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

function TrialsPanel() {
  const [items, setItems] = useState<TrialRequest[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() { setLoading(true); try { setItems(await listTrialRequests()); } finally { setLoading(false); } }
  useEffect(() => { refresh(); }, []);

  const pending = items.filter((t) => t.status === 'pending').length;

  return (
    <div>
      <div className="mb-3 text-xs text-slate-500">
        共 <span className="tnum font-semibold text-slate-700">{items.length}</span> 条申请,
        待处理 <span className="tnum font-semibold text-amber-700">{pending}</span> 条 ·
        处理流程:去「邀请码」页生成 → 复制注册链接发给对方 → 回来标记已处理
      </div>
      <div className="bg-white border border-slate-200 rounded overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="text-left px-3 py-2 font-semibold">称呼</th>
              <th className="text-left px-3 py-2 font-semibold">联系方式</th>
              <th className="text-left px-3 py-2 font-semibold">用途说明</th>
              <th className="text-left px-3 py-2 font-semibold">状态</th>
              <th className="text-left px-3 py-2 font-semibold">提交时间</th>
              <th className="text-right px-3 py-2 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id} className={`border-t border-slate-100 hover:bg-slate-50 ${t.status === 'done' ? 'opacity-50' : ''}`}>
                <td className="px-3 py-2 text-slate-800">{t.name}</td>
                <td className="px-3 py-2 font-mono text-slate-700 select-all">{t.contact}</td>
                <td className="px-3 py-2 text-slate-600 max-w-[300px] truncate" title={t.note || ''}>{t.note || '-'}</td>
                <td className="px-3 py-2">
                  <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${t.status === 'done' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {t.status === 'done' ? '已处理' : '待处理'}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs text-slate-500 tnum">{new Date(t.created_at).toLocaleString()}</td>
                <td className="px-3 py-2 text-right">
                  {t.status === 'pending' && (
                    <button
                      onClick={async () => { try { await markTrialRequestDone(t.id); refresh(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); } }}
                      className="text-xs text-emerald-700 hover:underline mr-2"
                    >标记已处理</button>
                  )}
                  <button
                    onClick={async () => { if (confirm('删除这条申请?')) { try { await deleteTrialRequest(t.id); refresh(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); } } }}
                    className="text-xs text-rose-600 hover:underline"
                  >删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <div className="p-4 text-center text-sm text-slate-500">加载中...</div>}
        {!loading && items.length === 0 && <div className="p-4 text-center text-sm text-slate-500">还没有试用申请</div>}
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
