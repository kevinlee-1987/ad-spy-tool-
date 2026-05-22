import { useState } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function LoginPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState(searchParams.get('code') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else await signup(email, password, name || undefined, inviteCode.trim() || undefined);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const isLogin = mode === 'login';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-8 w-full max-w-sm">
        <h1 className="text-lg font-semibold text-slate-900 mb-1">Ad Spy Tool</h1>
        <p className="text-xs text-slate-500 mb-6">
          {isLogin ? '登录到你的库' : '创建账号(需要管理员邀请码;首个注册者自动成为 admin)'}
        </p>

        <form onSubmit={onSubmit} className="space-y-3">
          {!isLogin && (
            <>
              <Field label="邀请码(首个注册可留空)">
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono uppercase"
                  placeholder="向管理员索取"
                />
              </Field>
              <Field label="昵称(可选)">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
                  placeholder="留空用邮箱前缀"
                />
              </Field>
            </>
          )}
          <Field label="邮箱">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="you@example.com"
            />
          </Field>
          <Field label={isLogin ? '密码' : '密码(至少 6 位)'}>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isLogin ? undefined : 6}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
            />
          </Field>

          {error && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-3 py-2 bg-slate-900 text-white text-sm font-medium rounded hover:bg-slate-800 disabled:bg-slate-300"
          >
            {submitting ? '处理中...' : isLogin ? '登录' : '注册并登录'}
          </button>
        </form>

        <div className="mt-5 text-xs text-slate-500 text-center">
          {isLogin ? (
            <>没有账号? <Link to="/signup" className="text-blue-600 hover:underline">去注册</Link></>
          ) : (
            <>已有账号? <Link to="/login" className="text-blue-600 hover:underline">去登录</Link></>
          )}
        </div>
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
