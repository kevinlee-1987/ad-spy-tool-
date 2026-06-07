import { useEffect, useState } from 'react';
import { testLLM, PROVIDERS, type LlmProvider } from '../api/llm';
import { cleanupDivergentTags } from '../api/library';
import { snapshotAll, streamSnapshot, type SnapshotLog } from '../api/landings';
import { changePassword } from '../api/auth';
import { useI18n } from '../i18n';
import { useSettings } from '../hooks/useSettings';
import { useAuth } from '../hooks/useAuth';
import LanguageSwitcher from '../components/LanguageSwitcher';
import PageHeader from '../components/PageHeader';
import { getSource, setSource, SOURCES, type SourceId } from '../api/sources';

export default function SettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { settings, saveKey, saveDefaultProvider } = useSettings();

  const [savedFlag, setSavedFlag] = useState<string | null>(null);
  const [snapLogs, setSnapLogs] = useState<SnapshotLog[]>([]);
  const [snapQueue, setSnapQueue] = useState<{ size: number; pending: number }>({ size: 0, pending: 0 });

  const isAdmin = user?.role === 'admin';

  // 全量快照是 admin 功能(后端 snapshot-all 已 requireAdmin),普通用户不连快照 SSE
  useEffect(() => {
    if (!isAdmin) return;
    const close = streamSnapshot({
      onLog: (l) => setSnapLogs((prev) => [...prev.slice(-200), l]),
      onQueue: setSnapQueue,
    });
    return close;
  }, [isAdmin]);

  function flash(label: string) {
    setSavedFlag(label);
    setTimeout(() => setSavedFlag(null), 1800);
  }

  async function handleSetDefault(p: LlmProvider) {
    try {
      await saveDefaultProvider(p);
      flash('llm-default');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  const defaultProvider = settings?.default_llm_provider || 'gemini';

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle="所有 API Key 存于服务器,跟你账号绑定,多设备登录会同步" />
      <div className="max-w-2xl space-y-6">

        <Card>
          <Label>账号</Label>
          <div className="text-sm text-slate-700">
            {user?.name || user?.email}
            {user?.role === 'admin' && <span className="ml-2 px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] rounded">admin</span>}
          </div>
          <div className="text-xs text-slate-500 mt-1">{user?.email}</div>
          <ChangePasswordForm />
        </Card>

        <Card>
          <Label>{t('settings.language')}</Label>
          <LanguageSwitcher />
        </Card>

        <DataSourcePicker />

        <KeyCard
          title="🔑 SearchApi.io API Key"
          subtitle="抓 Meta Ad Library 数据。$40/月 = 1 万次。"
          signupUrl="https://www.searchapi.io/"
          provider="searchapi"
          configured={!!settings?.has.searchapi}
          masked={settings?.masked.searchapi || null}
          onSave={async (v) => { await saveKey('searchapi', v); flash('searchapi'); }}
          saved={savedFlag === 'searchapi'}
        />

        <KeyCard
          title="🔑 metapi.io API Key"
          subtitle="Facebook Ad Library 异步任务 API,2 年历史数据,$29/月起 = 25k 条。"
          signupUrl="https://metapi.io/"
          provider="metapi"
          configured={!!settings?.has.metapi}
          masked={settings?.masked.metapi || null}
          onSave={async (v) => { await saveKey('metapi', v); flash('metapi'); }}
          saved={savedFlag === 'metapi'}
        />

        <KeyCard
          title="🔑 Meta Ad Library (官方) Access Token"
          subtitle="Facebook 官方 API,免费。仅 EU/UK 商业广告完整开放;US 只覆盖政治类。强烈建议用 System User Token(永不过期),否则 60 天要换。"
          signupUrl="https://developers.facebook.com/tools/explorer/"
          provider="meta"
          configured={!!settings?.has.meta}
          masked={settings?.masked.meta || null}
          onSave={async (v) => { await saveKey('meta', v); flash('meta'); }}
          saved={savedFlag === 'meta'}
        />

        <Card>
          <Label>
            LLM 默认 provider
            {savedFlag === 'llm-default' && <Saved>{t('common.saved')}</Saved>}
          </Label>
          <p className="text-xs text-slate-500 -mt-1 mb-2">
            所有打标 / 分析动作默认用这个,下方分别配各自 key。
          </p>
          <div className="grid grid-cols-3 gap-2">
            {PROVIDERS.map((p) => {
              const has = !!settings?.has[p.id];
              const isDefault = defaultProvider === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => handleSetDefault(p.id)}
                  className={`px-3 py-2 rounded border text-sm transition text-left ${
                    isDefault
                      ? 'border-brand-600 bg-brand-50 text-slate-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-medium flex items-center justify-between">
                    {p.label}
                    {has ? (
                      <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded">已配</span>
                    ) : (
                      <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">未配</span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{p.model}</div>
                </button>
              );
            })}
          </div>
        </Card>

        <LlmKeysTabsCard
          savedFlag={savedFlag}
          onFlash={flash}
        />

        <Card>
          <Label>数据维护</Label>
          <p className="text-xs text-slate-500 -mt-1 mb-2">
            清理早期打标产生的"发散品类"文本(如 <code>pet supplies</code>),只保留固定 20 类清单内的标签。
          </p>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={async () => {
                if (!confirm('确定清理所有不在 20 类固定清单内的旧打标?')) return;
                try {
                  const r = await cleanupDivergentTags();
                  alert(`清理完成:删了 ${r.deleted} 条发散打标(总共 ${r.was} 条)。`);
                } catch (e) {
                  alert(e instanceof Error ? e.message : String(e));
                }
              }}
              className="px-3 py-1.5 bg-white border border-amber-300 text-amber-700 rounded text-sm hover:bg-amber-50"
            >
              清理发散品类打标
            </button>

            {isAdmin && (
              <button
                onClick={async () => {
                  if (!confirm('立刻对所有 Shopify domain 跑一次快照?\n后台串行,每 30s 一个 domain。')) return;
                  try {
                    await snapshotAll(true);
                    alert('已加入后台队列。进度看下方日志。');
                  } catch (e) {
                    alert(e instanceof Error ? e.message : String(e));
                  }
                }}
                className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-700 rounded text-sm hover:bg-emerald-50"
              >
                立刻快照全部 Shopify 站
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-2">
            系统默认每 24 小时自动快照一次。
          </p>

          {isAdmin && (snapLogs.length > 0 || snapQueue.size + snapQueue.pending > 0) && (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">快照进度</span>
                <span className="text-slate-500">
                  后台队列 {snapQueue.pending} 跑中 · {snapQueue.size} 等待
                </span>
              </div>
              <pre className="bg-slate-900 text-slate-100 text-[11px] rounded p-2 max-h-48 overflow-auto font-mono leading-relaxed">
                {snapLogs.length === 0
                  ? '(暂无快照日志)'
                  : snapLogs
                      .slice(-50)
                      .map((l) => `[${new Date(l.ts).toLocaleTimeString()}] ${l.level === 'error' ? '✗ ' : ''}${l.msg}`)
                      .join('\n')}
              </pre>
            </div>
          )}
        </Card>

      </div>
    </div>
  );
}

function LlmKeysTabsCard({ savedFlag, onFlash }: { savedFlag: string | null; onFlash: (l: string) => void }) {
  const { settings, saveKey } = useSettings();
  const [active, setActive] = useState<LlmProvider>('gemini');
  const cur = PROVIDERS.find((p) => p.id === active)!;
  return (
    <Card>
      <Label>🔑 LLM API Keys</Label>
      <div className="flex gap-1 mb-3 border-b border-slate-200">
        {PROVIDERS.map((p) => {
          const hasKey = !!settings?.has[p.id];
          return (
            <button
              key={p.id}
              onClick={() => setActive(p.id)}
              className={`px-3 py-1.5 text-xs font-medium border-b-2 transition flex items-center gap-1.5 ${
                active === p.id
                  ? 'border-brand-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {p.label}
              <span className={`w-1.5 h-1.5 rounded-full ${hasKey ? 'bg-emerald-500' : 'bg-slate-300'}`} />
            </button>
          );
        })}
      </div>
      <KeyForm
        provider={cur.id}
        label={cur.label}
        model={cur.model}
        signupUrl={cur.signupUrl}
        costHint={cur.costHint}
        configured={!!settings?.has[cur.id]}
        masked={settings?.masked[cur.id] || null}
        onSave={async (v) => { await saveKey(cur.id, v); onFlash(`llm-${cur.id}`); }}
        saved={savedFlag === `llm-${cur.id}`}
        testProvider={cur.id}
      />
    </Card>
  );
}

function KeyCard({
  title, subtitle, signupUrl, provider, configured, masked, onSave, saved,
}: {
  title: string;
  subtitle: string;
  signupUrl: string;
  provider: 'searchapi' | 'metapi' | 'meta';
  configured: boolean;
  masked: string | null;
  onSave: (v: string) => Promise<void>;
  saved: boolean;
}) {
  const meta = provider === 'metapi'
    ? { label: 'metapi.io', model: 'meta_ad_library (异步任务)', costHint: '$29-299/月 · 25k-2M 条' }
    : provider === 'meta'
    ? { label: 'Meta 官方', model: 'graph.facebook.com/v19.0/ads_archive', costHint: '免费 · 200 calls/h/token' }
    : { label: 'SearchApi.io', model: 'meta_ad_library + tiktok_ads_library', costHint: '$4-1 / 1k 次' };
  return (
    <Card>
      <Label>
        {title}
        {saved && <Saved>✓ 已保存</Saved>}
      </Label>
      <p className="text-xs text-slate-500 -mt-1 mb-2">{subtitle}</p>
      <KeyForm
        provider={provider}
        label={meta.label}
        model={meta.model}
        signupUrl={signupUrl}
        costHint={meta.costHint}
        configured={configured}
        masked={masked}
        onSave={onSave}
        saved={saved}
      />
    </Card>
  );
}

function KeyForm({
  label, model, signupUrl, costHint, configured, masked, onSave, saved, testProvider,
}: {
  provider: 'searchapi' | 'metapi' | 'meta' | LlmProvider;
  label: string;
  model: string;
  signupUrl: string;
  costHint: string;
  configured: boolean;
  masked: string | null;
  onSave: (v: string) => Promise<void>;
  saved: boolean;
  testProvider?: LlmProvider;
}) {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  async function handleSave() {
    setSubmitting(true);
    try {
      await onSave(value);
      setValue('');
      setResult({ ok: true, msg: '✓ 已保存到服务器' });
      setTimeout(() => setResult(null), 2000);
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTest() {
    if (!testProvider || !value.trim()) {
      setResult({ ok: false, msg: '先填 key 再测试(测试用刚填的,而非已保存的)' });
      return;
    }
    setTesting(true);
    setResult(null);
    try {
      const r = await testLLM(testProvider, value.trim());
      setResult(r.ok ? { ok: true, msg: `✓ Key 有效 · ${r.model}` } : { ok: false, msg: r.error || '失败' });
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div>
      <div className="text-xs text-slate-500 mb-2 flex items-center justify-between">
        <span>{model} · {costHint}</span>
        {configured ? (
          <span className="text-emerald-700 font-medium">已配:{masked || '****'}</span>
        ) : (
          <span className="text-amber-700">未配</span>
        )}
        {saved && <Saved>✓ 已保存</Saved>}
      </div>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={configured ? '已配置(留空保留;粘新值覆盖)' : `粘贴 ${label} 的 API Key`}
        rows={2}
        className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <div className="flex gap-2 mt-2 flex-wrap">
        <button
          onClick={handleSave}
          disabled={submitting || !value.trim()}
          className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
        >
          {submitting ? '保存中...' : '保存到服务器'}
        </button>
        {testProvider && (
          <button
            onClick={handleTest}
            disabled={testing || !value.trim()}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {testing ? '测试中...' : '测试'}
          </button>
        )}
        {configured && (
          <button
            onClick={async () => {
              if (!confirm(`确定清除 ${label} 的 key?`)) return;
              await onSave('');
              setResult({ ok: true, msg: '✓ 已清除' });
              setTimeout(() => setResult(null), 1500);
            }}
            className="px-4 py-2 bg-white border border-rose-300 text-rose-600 rounded text-sm hover:bg-rose-50"
          >
            清除
          </button>
        )}
        <a
          href={signupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 hover:underline text-sm self-center ml-auto"
        >
          去申请 →
        </a>
      </div>
      {result && (
        <div
          className={`mt-2 px-3 py-2 rounded text-xs ${
            result.ok
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          {result.msg}
        </div>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-lg p-5 space-y-3">
      {children}
    </div>
  );
}

function DataSourcePicker() {
  const { settings } = useSettings();
  const [current, setCurrent] = useState<SourceId>(getSource());

  function pick(id: SourceId) {
    setSource(id);
    setCurrent(id);
  }

  const visible: SourceId[] = ['searchapi', 'metapi', 'meta'];

  return (
    <Card>
      <Label>📡 广告抓取源 (Ad Source)</Label>
      <p className="text-xs text-slate-500 -mt-1 mb-2">
        全站快速试搜、批量任务默认走这个源。切换后立即生效,需对应 key 已配。
      </p>
      <div className="grid grid-cols-3 gap-2">
        {visible.map((id) => {
          const s = SOURCES[id];
          const isCur = current === id;
          const has = id === 'metapi' ? !!settings?.has.metapi
            : id === 'searchapi' ? !!settings?.has.searchapi
            : id === 'meta' ? !!settings?.has.meta
            : false;
          return (
            <button
              key={id}
              onClick={() => pick(id)}
              className={`px-3 py-2 rounded border text-sm transition text-left ${
                isCur
                  ? 'border-brand-600 bg-brand-50 text-slate-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="font-medium flex items-center justify-between">
                {s.label}
                {has ? (
                  <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded">已配</span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">未配</span>
                )}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">{s.description}</div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700 flex items-center justify-between">
      {children}
    </label>
  );
}

function Saved({ children }: { children: React.ReactNode }) {
  return <span className="text-emerald-600 text-xs font-normal">{children}</span>;
}

function ChangePasswordForm() {
  const [open, setOpen] = useState(false);
  const [oldP, setOldP] = useState('');
  const [newP, setNewP] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  async function submit() {
    if (newP.length < 6) { setMsg({ ok: false, t: '新密码至少 6 位' }); return; }
    setBusy(true);
    try {
      await changePassword(oldP, newP);
      setMsg({ ok: true, t: '✓ 密码已修改' });
      setOldP(''); setNewP('');
      setTimeout(() => { setOpen(false); setMsg(null); }, 1500);
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <button onClick={() => setOpen(true)} className="mt-2 text-xs text-blue-600 hover:underline">修改密码</button>;
  }
  return (
    <div className="mt-2 space-y-2 border-t border-slate-200 pt-3">
      <input type="password" value={oldP} onChange={(e) => setOldP(e.target.value)} placeholder="旧密码" className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm" />
      <input type="password" value={newP} onChange={(e) => setNewP(e.target.value)} placeholder="新密码(≥6 位)" className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm" />
      <div className="flex gap-2">
        <button onClick={submit} disabled={busy || !oldP || newP.length < 6} className="px-3 py-1.5 bg-slate-900 text-white text-xs rounded font-medium hover:bg-slate-800 disabled:bg-slate-300">
          {busy ? '提交中...' : '确认修改'}
        </button>
        <button onClick={() => { setOpen(false); setMsg(null); setOldP(''); setNewP(''); }} className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs rounded">取消</button>
      </div>
      {msg && <div className={`text-xs px-2 py-1 rounded ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{msg.t}</div>}
    </div>
  );
}
