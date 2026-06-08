import { useState } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { Check, SealCheck } from '@phosphor-icons/react';
import { useAuth } from '../hooks/useAuth';
import { submitTrialRequest } from '../api/admin';
import ContactCard from '../components/marketing/ContactCard';

const SELLING_POINTS = [
  { title: '批量抓取 Meta 广告库', desc: '一次提交几十个关键词，自动抓全在投广告' },
  { title: 'AI 打标 + 热度评分', desc: '0-100 热度分，一眼分辨爆款、常青、凉了' },
  { title: '独立站销量验证', desc: '广告火不火 × 卖得动不动，交叉验证再开品' },
];

export default function LoginPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/library';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState(searchParams.get('code') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTrialForm, setShowTrialForm] = useState(false);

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
    <div className="min-h-screen flex bg-white">
      {/* 左侧品牌区(移动端隐藏) */}
      <div className="hidden lg:flex w-[34%] bg-slate-950 text-white flex-col justify-between p-9 relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-brand-600/25 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -left-20 w-80 h-80 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
        <Link to="/" className="flex items-center gap-2.5 relative">
          <span className="w-9 h-9 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-xl">
            L
          </span>
          <span className="text-xl font-bold tracking-tight">Lookads</span>
        </Link>

        <div className="relative">
          <h1 className="text-2xl font-bold leading-snug mb-8">
            找爆款，
            <br />
            从凭感觉到看数据
          </h1>
          <div className="space-y-5">
            {SELLING_POINTS.map((p) => (
              <div key={p.title} className="flex gap-3.5">
                <span className="w-6 h-6 rounded-full bg-brand-600/25 text-brand-300 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Check size={14} weight="bold" />
                </span>
                <div>
                  <div className="font-semibold text-sm">{p.title}</div>
                  <div className="text-sm text-slate-400">{p.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-500 relative">© {new Date().getFullYear()} Lookads</div>
      </div>

      {/* 右侧表单区 */}
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50 lg:bg-white overflow-y-auto">
        <div className="w-full max-w-sm py-8">
          {/* 移动端顶部 logo */}
          <Link to="/" className="lg:hidden flex items-center gap-2 mb-8 justify-center">
            <span className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-lg">
              L
            </span>
            <span className="text-lg font-bold text-slate-900">Lookads</span>
          </Link>

          <h2 className="text-xl font-bold text-slate-900 mb-1">
            {isLogin ? '登录' : '创建账号'}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            {isLogin ? '欢迎回来' : '需要邀请码,没有的话可在下方申请试用'}
          </p>

          <form onSubmit={onSubmit} className="space-y-3.5">
            {!isLogin && (
              <>
                <Field label="邀请码">
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-mono uppercase focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                    placeholder="例如 A1B2C3D4E5"
                  />
                </Field>
                <Field label="昵称(可选)">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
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
                autoFocus={isLogin}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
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
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
              />
            </Field>

            {error && (
              <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-3 py-2.5 bg-brand-600 text-white text-sm font-semibold rounded-lg hover:bg-brand-700 disabled:bg-slate-300"
            >
              {submitting ? '处理中...' : isLogin ? '登录' : '注册并登录'}
            </button>
          </form>

          <div className="mt-5 text-xs text-slate-500 text-center">
            {isLogin ? (
              <>没有账号? <Link to="/signup" className="text-brand-600 hover:underline">去注册</Link></>
            ) : (
              <>已有账号? <Link to="/login" className="text-brand-600 hover:underline">去登录</Link></>
            )}
          </div>

          {/* 注册页:没有邀请码 → 试用申请 */}
          {!isLogin && (
            <div className="mt-6 border-t border-slate-200 pt-5">
              {showTrialForm ? (
                <TrialRequestForm onClose={() => setShowTrialForm(false)} />
              ) : (
                <button
                  onClick={() => setShowTrialForm(true)}
                  className="w-full px-3 py-2.5 border border-brand-200 bg-brand-50 text-brand-700 text-sm font-medium rounded-lg hover:bg-brand-100"
                >
                  还没有邀请码？申请试用 →
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TrialRequestForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await submitTrialRequest(name.trim(), contact.trim(), note.trim() || undefined);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          <SealCheck size={18} weight="fill" className="mt-0.5 flex-shrink-0 text-emerald-500" />
          <span>已收到申请，通常 1 个工作日内通过你留的联系方式回复。也可以直接联系我们：</span>
        </div>
        <ContactCard compact />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="text-sm font-semibold text-slate-900">申请试用</div>
      <p className="text-xs text-slate-500">留下联系方式，我们发邀请码给你（通常 1 个工作日内）</p>
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        placeholder="怎么称呼你"
        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
      />
      <input
        type="text"
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        required
        placeholder="微信号 / Telegram / 邮箱"
        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
      />
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="简单说说你的用途(选填,如:独立站选品/广告投放)"
        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none resize-none"
      />
      {error && (
        <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">{error}</div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-slate-300 text-slate-600 text-sm rounded-lg hover:bg-slate-50"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 px-3 py-2 bg-brand-600 text-white text-sm font-semibold rounded-lg hover:bg-brand-700 disabled:bg-slate-300"
        >
          {submitting ? '提交中...' : '提交申请'}
        </button>
      </div>
    </form>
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
