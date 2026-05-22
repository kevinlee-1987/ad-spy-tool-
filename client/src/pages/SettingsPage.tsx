import { useEffect, useState } from 'react';
import { getToken, setToken } from '../api/adLibrary';
import { getSearchApiKey, setSearchApiKey } from '../api/searchapi';
import {
  getKey, setKey, testLLM,
  getDefaultProvider, setDefaultProvider,
  PROVIDERS, type LlmProvider,
} from '../api/llm';
import { cleanupDivergentTags } from '../api/library';
import { snapshotAll, streamSnapshot, type SnapshotLog } from '../api/landings';
import { getSource, setSource, SOURCES, type SourceId } from '../api/sources';
import { useI18n } from '../i18n';
import LanguageSwitcher from '../components/LanguageSwitcher';
import PageHeader from '../components/PageHeader';

export default function SettingsPage() {
  const { t } = useI18n();
  const [source, setSourceState] = useState<SourceId>(getSource());
  const [metaToken, setMetaToken] = useState('');
  const [searchApiKey, setSearchApiKeyState] = useState('');
  const [llmKeys, setLlmKeys] = useState<Record<LlmProvider, string>>({ gemini: '', openai: '', deepseek: '' });
  const [defaultProvider, setDefaultProviderState] = useState<LlmProvider>(getDefaultProvider());
  const [savedFlag, setSavedFlag] = useState<string | null>(null);
  const [snapLogs, setSnapLogs] = useState<SnapshotLog[]>([]);
  const [snapQueue, setSnapQueue] = useState<{ size: number; pending: number }>({ size: 0, pending: 0 });

  useEffect(() => {
    setMetaToken(getToken());
    setSearchApiKeyState(getSearchApiKey());
    setLlmKeys({
      gemini: getKey('gemini'),
      openai: getKey('openai'),
      deepseek: getKey('deepseek'),
    });

    const close = streamSnapshot({
      onLog: (l) => setSnapLogs((prev) => [...prev.slice(-200), l]),
      onQueue: setSnapQueue,
    });
    return close;
  }, []);

  function flash(label: string) {
    setSavedFlag(label);
    setTimeout(() => setSavedFlag(null), 1800);
  }

  function handleSaveSource(s: SourceId) {
    setSourceState(s);
    setSource(s);
    flash('source');
  }

  function handleSaveMetaToken() {
    setToken(metaToken.trim());
    flash('meta');
  }

  function handleSaveSearchApiKey() {
    setSearchApiKey(searchApiKey.trim());
    flash('searchapi');
  }

  function handleSaveLlmKey(p: LlmProvider) {
    setKey(p, llmKeys[p].trim());
    flash(`llm-${p}`);
  }

  function handleSetDefault(p: LlmProvider) {
    setDefaultProviderState(p);
    setDefaultProvider(p);
    flash('llm-default');
  }

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <div className="max-w-2xl space-y-6">

      <Card>
        <Label>{t('settings.language')}</Label>
        <LanguageSwitcher />
      </Card>

      <Card>
        <Label>
          {t('settings.dataSource')}
          {savedFlag === 'source' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <div className="space-y-2 mt-1">
          {(Object.values(SOURCES) as (typeof SOURCES)[SourceId][]).map((s) => (
            <label
              key={s.id}
              className={`flex gap-3 cursor-pointer p-3 border rounded transition ${
                source === s.id
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <input
                type="radio"
                name="source"
                checked={source === s.id}
                onChange={() => handleSaveSource(s.id)}
                className="accent-brand-600 mt-0.5"
              />
              <div className="flex-1">
                <div className="font-medium text-slate-800 text-sm flex items-center gap-2">
                  {s.label}
                  {s.hasToken() ? (
                    <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded">
                      ✓ {t('settings.sourceTokenOk')}
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">
                      {t('settings.sourceTokenMissing')}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {s.id === 'searchapi' ? t('settings.sourceSearchApiDesc') : t('settings.sourceMetaDesc')}
                </div>
              </div>
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <Label>
          🔑 SearchApi.io API Key
          {savedFlag === 'searchapi' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <textarea
          value={searchApiKey}
          onChange={(e) => setSearchApiKeyState(e.target.value)}
          placeholder={t('settings.searchApiKeyPlaceholder')}
          rows={2}
          className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleSaveSearchApiKey}
            disabled={!searchApiKey.trim()}
            className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
          >
            {t('common.save')}
          </button>
          <button
            onClick={() => {
              setSearchApiKey('');
              setSearchApiKeyState('');
            }}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50"
          >
            {t('common.clear')}
          </button>
          <a
            href="https://www.searchapi.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-600 hover:underline text-sm self-center ml-auto"
          >
            {t('settings.searchApiGetKey')} →
          </a>
        </div>
      </Card>

      <Card>
        <Label>
          LLM 打标默认 provider
          {savedFlag === 'llm-default' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <p className="text-xs text-slate-500 -mt-1 mb-2">
          所有打标动作(任务自动 + Library 重打)用这个 provider。下方各自配 key。
        </p>
        <div className="grid grid-cols-3 gap-2">
          {PROVIDERS.map((p) => {
            const hasKey = !!llmKeys[p.id];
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
                  {hasKey ? (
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
        keys={llmKeys}
        savedFlag={savedFlag}
        onChange={(p, v) => setLlmKeys((prev) => ({ ...prev, [p]: v }))}
        onSave={(p) => handleSaveLlmKey(p)}
      />

      <Card>
        <Label>
          🔑 {t('settings.tokenLabel')}
          {savedFlag === 'meta' && <Saved>{t('common.saved')}</Saved>}
        </Label>
        <p className="text-xs text-slate-500 -mt-1 mb-2">{t('settings.metaTokenHint')}</p>
        <textarea
          value={metaToken}
          onChange={(e) => setMetaToken(e.target.value)}
          placeholder={t('settings.tokenPlaceholder')}
          rows={2}
          className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleSaveMetaToken}
            disabled={!metaToken.trim()}
            className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
          >
            {t('common.save')}
          </button>
          <button
            onClick={() => {
              setToken('');
              setMetaToken('');
            }}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50"
          >
            {t('common.clear')}
          </button>
        </div>
      </Card>

      <Card>
        <Label>数据维护</Label>
        <p className="text-xs text-slate-500 -mt-1 mb-2">
          清理早期打标产生的"发散品类"文本(如 <code>pet supplies</code>、<code>3c gadgets</code>),
          只保留固定 20 类清单内的标签。清理后请去 Tasks 页对相关任务点「全部重打标」。
        </p>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={async () => {
              if (!confirm('确定清理所有不在 20 类固定清单内的旧打标?')) return;
              try {
                const r = await cleanupDivergentTags();
                alert(`清理完成:删了 ${r.deleted} 条发散打标(总共 ${r.was} 条)。去 Tasks 页对任务点「全部重打标」补回标签。`);
              } catch (e) {
                alert(e instanceof Error ? e.message : String(e));
              }
            }}
            className="px-3 py-1.5 bg-white border border-amber-300 text-amber-700 rounded text-sm hover:bg-amber-50"
          >
            清理发散品类打标
          </button>

          <button
            onClick={async () => {
              if (!confirm('立刻对所有 Shopify domain 跑一次快照(用于趋势对比)?\n后台串行执行,大概每 30s 处理一个 domain。')) return;
              try {
                await snapshotAll(true);
                alert('已加入后台队列。进度在素材库的 📈 趋势 modal 里看,或服务器 stdout 看 [task] snapshot 日志。');
              } catch (e) {
                alert(e instanceof Error ? e.message : String(e));
              }
            }}
            className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-700 rounded text-sm hover:bg-emerald-50"
          >
            立刻快照全部 Shopify 站
          </button>
        </div>
        <p className="text-[10px] text-slate-400 mt-2">
          系统默认每 24 小时自动快照一次(可通过 SNAPSHOT_INTERVAL_HOURS 环境变量调整);至少 2 次快照后能看趋势。
        </p>

        {(snapLogs.length > 0 || snapQueue.size + snapQueue.pending > 0) && (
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

      <div className="bg-slate-100 border border-slate-200 rounded-lg p-5 text-sm text-slate-600 space-y-2">
        <div className="font-semibold text-slate-700">{t('settings.howToTitle')}</div>
        <ol className="list-decimal list-inside space-y-1 ml-1">
          <li>
            {t('settings.howTo1Pre')}
            <a
              href="https://developers.facebook.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 hover:underline"
            >
              {t('settings.howTo1Link')}
            </a>
          </li>
          <li>{t('settings.howTo2')}</li>
          <li>
            {t('settings.howTo3Pre')}
            <a
              href="https://developers.facebook.com/tools/explorer/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 hover:underline"
            >
              {t('settings.howTo3Link')}
            </a>
            {t('settings.howTo3Post')}
          </li>
          <li>{t('settings.howTo4')}</li>
        </ol>
      </div>
      </div>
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

function LlmKeysTabsCard({
  keys, savedFlag, onChange, onSave,
}: {
  keys: Record<LlmProvider, string>;
  savedFlag: string | null;
  onChange: (p: LlmProvider, v: string) => void;
  onSave: (p: LlmProvider) => void;
}) {
  const [active, setActive] = useState<LlmProvider>('gemini');
  const cur = PROVIDERS.find((p) => p.id === active)!;
  return (
    <Card>
      <Label>🔑 LLM API Keys</Label>
      <div className="flex gap-1 mb-3 border-b border-slate-200">
        {PROVIDERS.map((p) => {
          const hasKey = !!keys[p.id];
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
      <LlmKeyForm
        provider={cur.id}
        label={cur.label}
        model={cur.model}
        signupUrl={cur.signupUrl}
        costHint={cur.costHint}
        value={keys[cur.id]}
        onChange={(v) => onChange(cur.id, v)}
        onSave={() => onSave(cur.id)}
        saved={savedFlag === `llm-${cur.id}`}
      />
    </Card>
  );
}

function LlmKeyForm({
  provider, label, model, signupUrl, costHint, value, onChange, onSave, saved,
}: {
  provider: LlmProvider;
  label: string;
  model: string;
  signupUrl: string;
  costHint: string;
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  saved: boolean;
}) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  async function handleTest() {
    if (!value.trim()) {
      setResult({ ok: false, msg: '先填 key' });
      return;
    }
    setTesting(true);
    setResult(null);
    try {
      const r = await testLLM(provider, value.trim());
      setResult(r.ok
        ? { ok: true, msg: `✓ Key 有效 · 模型 ${r.model}` }
        : { ok: false, msg: r.error || '调用失败' });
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
        {saved && <Saved>✓ 已保存</Saved>}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`粘贴 ${label} 的 API Key`}
        rows={2}
        className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <div className="flex gap-2 mt-2 flex-wrap">
        <button
          onClick={onSave}
          disabled={!value.trim()}
          className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 text-sm"
        >
          保存
        </button>
        <button
          onClick={handleTest}
          disabled={testing || !value.trim()}
          className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          {testing ? '测试中...' : '测试'}
        </button>
        <button
          onClick={() => { onChange(''); setResult(null); }}
          className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded text-sm hover:bg-slate-50"
        >
          清除
        </button>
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
