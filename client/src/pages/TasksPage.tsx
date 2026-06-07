import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { COUNTRIES } from '../utils/countries';
import { PROVIDERS } from '../api/llm';
import { useSettings } from '../hooks/useSettings';
import { currentSource } from '../api/sources';
import { retagTask, scrapeLandings } from '../api/library';
import {
  createTask,
  listTasks,
  streamTask,
  deleteTask,
  cancelTask,
  type Task,
  type TaskLogEvent,
} from '../api/tasks';

const STATUS_STYLES: Record<Task['status'], string> = {
  pending: 'bg-slate-100 text-slate-600',
  running: 'bg-blue-100 text-blue-700',
  done: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-rose-100 text-rose-700',
};

const PROVIDER_LABEL: Record<string, string> = Object.fromEntries(PROVIDERS.map((p) => [p.id, p.label]));
const PROVIDER_COST: Record<string, number> = { gemini: 0.0001, openai: 0.00015, deepseek: 0.00002 };

export default function TasksPage() {
  const { hasSearchApi, hasMetapi, activeProvider } = useSettings();
  const source = currentSource();
  const sourceId: 'searchapi' | 'metapi' = source.id === 'metapi' ? 'metapi' : 'searchapi';
  const hasKey = sourceId === 'metapi' ? hasMetapi : hasSearchApi;
  const defaultProvider = activeProvider || 'gemini';
  const providerLabel = PROVIDER_LABEL[defaultProvider] || defaultProvider;
  const providerCost = PROVIDER_COST[defaultProvider] || 0.0001;

  const [kwText, setKwText] = useState('');
  const [country, setCountry] = useState('US');
  const [activeStatus, setActiveStatus] = useState<'ACTIVE' | 'INACTIVE' | 'ALL'>('ACTIVE');
  const [mediaType, setMediaType] = useState<'ALL' | 'IMAGE' | 'VIDEO'>('ALL');
  const [perKeywordLimit, setPerKeywordLimit] = useState(60);
  const [autoTag, setAutoTag] = useState(true);
  const [autoScrape, setAutoScrape] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [logs, setLogs] = useState<Record<string, TaskLogEvent[]>>({});
  const streamRef = useRef<Record<string, () => void>>({});

  const kwList = useMemo(
    () => kwText.split(/[\n,;,;]+/).map((s) => s.trim()).filter(Boolean),
    [kwText],
  );
  const estQuota = kwList.length * perKeywordLimit;

  async function refresh() {
    try {
      const data = await listTasks();
      setTasks(data);
    } catch (e) {
      console.error(e);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  // 自动给"running/pending"任务挂 SSE,完成后自动断开
  useEffect(() => {
    for (const task of tasks) {
      if ((task.status === 'running' || task.status === 'pending') && !streamRef.current[task.id]) {
        const close = streamTask(task.id, {
          // SSE 瞬断重连后,任务可能已在断线期间结束:snapshot 给终态就收尾
          onSnapshot: (t) => {
            if (t.status === 'done' || t.status === 'failed') {
              setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...t } : x)));
              streamRef.current[t.id]?.();
              delete streamRef.current[t.id];
            }
          },
          onProgress: (p) => {
            setTasks((prev) =>
              prev.map((t) =>
                t.id === p.id
                  ? {
                      ...t,
                      status: p.status,
                      progress_done: p.progress_done,
                      progress_total: p.progress_total,
                      ads_count: p.ads_count,
                      ads_new: p.ads_new,
                      error: p.error,
                    }
                  : t,
              ),
            );
            if (p.status === 'done' || p.status === 'failed') {
              // 浏览器通知
              try {
                if ('Notification' in window && Notification.permission === 'granted') {
                  const t = tasks.find((x) => x.id === p.id);
                  new Notification(`任务 ${p.status === 'done' ? '完成' : '失败'}`, {
                    body: `${t?.name || p.id} · 抓取 ${p.ads_count} 条`,
                    icon: '/favicon.svg',
                  });
                }
              } catch {}
              streamRef.current[p.id]?.();
              delete streamRef.current[p.id];
            }
          },
          onLog: (l) => {
            setLogs((prev) => ({
              ...prev,
              [l.id]: [...(prev[l.id] || []).slice(-200), l],
            }));
          },
          onClose: () => {
            delete streamRef.current[task.id];
          },
        });
        streamRef.current[task.id] = close;
      }
    }
    return () => {
      // 卸载时关掉全部 SSE
    };
  }, [tasks]);

  useEffect(() => {
    return () => {
      Object.values(streamRef.current).forEach((close) => close());
      streamRef.current = {};
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!hasKey) {
      setError(`请先在 Settings 配置 ${source.label} API Key`);
      return;
    }
    if (kwList.length === 0) {
      setError('请输入至少一个关键词');
      return;
    }
    // 第一次真正提交任务时才请求通知权限(进页就弹会被 Chrome 警告)
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    setSubmitting(true);
    try {
      const t = await createTask({
        keywords: kwList,
        country,
        active_status: activeStatus,
        media_type: mediaType,
        per_keyword_limit: perKeywordLimit,
        auto_tag: autoTag,
        auto_scrape_landing: autoScrape,
        source: sourceId,
      });
      setTasks((prev) => [t, ...prev]);
      setKwText('');
      setOpenId(t.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="批量抓取任务"
        subtitle={`一次提交多关键词,后台串行跑 ${source.label},结果入库去重`}
      />

      {!hasKey && (
        <div className="mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded text-sm text-amber-800">
          {source.label} API Key 未配置。
          <Link to="/settings" className="ml-2 text-amber-900 underline">
            前往设置
          </Link>
        </div>
      )}

      <form onSubmit={onSubmit} className="bg-white border border-slate-200 rounded-md p-5 mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
              关键词列表(一行一个,或用逗号/分号分隔)
            </label>
            <textarea
              value={kwText}
              onChange={(e) => setKwText(e.target.value)}
              rows={8}
              placeholder={'cooler bag\nyoga mat\ndog carrier'}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <div className="mt-2 text-xs text-slate-500 flex items-center gap-4">
              <span>
                共 <span className="font-semibold text-slate-700 tnum">{kwList.length}</span> 个关键词
              </span>
              <span>
                预计 {source.label} 调用上限{' '}
                <span className="font-semibold text-slate-700 tnum">{estQuota}</span> 次
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <Field label="目标国家">
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.cn}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="广告状态">
              <select
                value={activeStatus}
                onChange={(e) => setActiveStatus(e.target.value as 'ACTIVE' | 'INACTIVE' | 'ALL')}
                className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
              >
                <option value="ACTIVE">活跃中</option>
                <option value="ALL">全部</option>
                <option value="INACTIVE">已停投</option>
              </select>
            </Field>
            <Field label="媒体类型">
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as 'ALL' | 'IMAGE' | 'VIDEO')}
                className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
              >
                <option value="ALL">全部</option>
                <option value="IMAGE">图片</option>
                <option value="VIDEO">视频</option>
              </select>
            </Field>
            <Field label="每关键词上限">
              <input
                type="number"
                min={5}
                max={500}
                value={perKeywordLimit}
                onChange={(e) => setPerKeywordLimit(Math.max(5, Math.min(500, Number(e.target.value) || 60)))}
                className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm tnum"
              />
            </Field>

            <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={autoTag}
                onChange={(e) => setAutoTag(e.target.checked)}
                className="mt-0.5 accent-slate-900"
              />
              <span>
                抓完后自动用 <span className="font-medium">{providerLabel}</span> 打标(品类/创意/卖点/价格段)。约 <span className="tnum">${(estQuota * providerCost).toFixed(2)}</span>。
              </span>
            </label>

            <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScrape}
                onChange={(e) => setAutoScrape(e.target.checked)}
                className="mt-0.5 accent-slate-900"
              />
              <span>抓完后自动探测落地页 Shopify 销量(新品节奏 / 价格段 / 断货率)</span>
            </label>

            {error && (
              <div className="px-2.5 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !hasKey || kwList.length === 0}
              className="w-full px-3 py-2 bg-slate-900 text-white text-sm font-medium rounded hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed"
            >
              {submitting ? '提交中...' : '提交任务'}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            任务列表
          </div>
          <button
            onClick={refresh}
            className="text-xs text-slate-500 hover:text-slate-900"
          >
            刷新
          </button>
        </div>
        {tasks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">还没有任务</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="text-left px-4 py-2 font-semibold">任务</th>
                <th className="text-left px-4 py-2 font-semibold">状态</th>
                <th className="text-right px-4 py-2 font-semibold">抓取进度</th>
                <th className="text-right px-4 py-2 font-semibold">抓取/新增</th>
                <th className="text-right px-4 py-2 font-semibold">LLM</th>
                <th className="text-right px-4 py-2 font-semibold">Landing</th>
                <th className="text-left px-4 py-2 font-semibold">创建</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  open={openId === task.id}
                  onToggle={() => setOpenId(openId === task.id ? null : task.id)}
                  logs={logs[task.id] || []}
                  onDeleted={() => {
                    setTasks((prev) => prev.filter((t) => t.id !== task.id));
                    if (openId === task.id) setOpenId(null);
                    streamRef.current[task.id]?.();
                    delete streamRef.current[task.id];
                  }}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ProgressCell({ done, total }: { done: number; total: number }) {
  if (total === 0) return <span className="text-xs text-slate-300">—</span>;
  const pct = Math.round((done / total) * 100);
  const full = done === total;
  return (
    <span
      className={`inline-block px-1.5 py-0.5 text-[11px] font-medium rounded ${
        full ? 'bg-emerald-100 text-emerald-700' : done > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
      }`}
      title={`${done} / ${total} (${pct}%)`}
    >
      {done}/{total}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function TaskRow({
  task,
  open,
  onToggle,
  logs,
  onDeleted,
}: {
  task: Task;
  open: boolean;
  onToggle: () => void;
  logs: TaskLogEvent[];
  onDeleted: () => void;
}) {
  const pct = task.progress_total > 0 ? Math.round((task.progress_done / task.progress_total) * 100) : 0;
  const [retagging, setRetagging] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { activeProvider } = useSettings();
  const providerLabel = PROVIDER_LABEL[activeProvider || 'gemini'] || activeProvider || 'gemini';

  async function handleDelete() {
    if (!confirm(`确定删除任务「${task.name}」?\n这会同时删除该任务下抓到的所有广告和打标(${task.ads_count} 条)。\n落地页 (landing_pages) 数据保留(其他任务可能也用到)。`)) return;
    setDeleting(true);
    try {
      await deleteTask(task.id);
      onDeleted();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
      setDeleting(false);
    }
  }

  async function handleRetag(onlyMissing: boolean) {
    // 后端会按 user_settings 判断是否有 LLM key,出错时弹友好信息

    setRetagging(true);
    try {
      await retagTask(task.id, { only_missing: onlyMissing });
      alert('已加入打标队列,在本任务的实时日志里看进度');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setRetagging(false);
    }
  }

  async function handleScrape(force: boolean) {
    setScraping(true);
    try {
      await scrapeLandings(task.id, force);
      alert('已加入落地页抓取队列,完成后素材库卡片会显示 Shopify 销量数据');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setScraping(false);
    }
  }

  return (
    <>
      <tr className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={onToggle}>
        <td className="px-4 py-2.5">
          <div className="font-medium text-slate-900">{task.name}</div>
          <div className="text-xs text-slate-500 mt-0.5">
            {task.keywords.length} 关键词 · {task.country} · {task.active_status} · {task.media_type}
          </div>
        </td>
        <td className="px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded ${STATUS_STYLES[task.status]}`}>
              {task.status}
            </span>
            {(task.status === 'running' || task.status === 'pending') && (
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (!confirm('确定中止该任务?已抓取的数据会保留。')) return;
                  try { await cancelTask(task.id); } catch (err) { alert(err instanceof Error ? err.message : String(err)); }
                }}
                className="text-[10px] px-1.5 py-0.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200"
              >
                中止
              </button>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5 text-right tnum text-slate-700">
          {task.progress_done}/{task.progress_total}
          <span className="ml-1 text-xs text-slate-500">({pct}%)</span>
        </td>
        <td className="px-4 py-2.5 text-right tnum text-slate-700">
          {task.ads_count}
          <span className="ml-1 text-xs text-emerald-600">+{task.ads_new}</span>
        </td>
        <td className="px-4 py-2.5 text-right tnum">
          <ProgressCell done={task.tag_progress?.done || 0} total={task.tag_progress?.total || 0} />
        </td>
        <td className="px-4 py-2.5 text-right tnum">
          <ProgressCell done={task.landing_progress?.done || 0} total={task.landing_progress?.total || 0} />
        </td>
        <td className="px-4 py-2.5 text-xs text-slate-500 tnum">
          {new Date(task.created_at).toLocaleString()}
        </td>
        <td className="px-4 py-2.5 text-xs text-slate-400">{open ? '▲' : '▼'}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={8} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
            {task.error && (
              <div className="mb-2 px-2.5 py-2 bg-rose-100 border border-rose-200 rounded text-xs text-rose-800">
                ERROR: {task.error}
              </div>
            )}
            <div className="mb-2 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              实时日志
            </div>
            <pre className="bg-slate-900 text-slate-100 text-xs rounded p-3 max-h-64 overflow-auto font-mono leading-relaxed">
              {logs.length === 0 ? '（暂无日志）' : logs.map((l) => `[${new Date(l.ts).toLocaleTimeString()}] ${l.level === 'error' ? '✗ ' : ''}${l.msg}`).join('\n')}
            </pre>
            <div className="mt-2 text-xs text-slate-500">
              关键词: <span className="text-slate-700">{task.keywords.join(', ')}</span>
            </div>
            {task.status === 'done' && (
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => handleRetag(true)}
                  disabled={retagging}
                  className="px-3 py-1.5 bg-slate-900 text-white text-xs rounded font-medium hover:bg-slate-800 disabled:bg-slate-400"
                >
                  {retagging ? '提交中...' : `用 ${providerLabel} 打标(只补缺失)`}
                </button>
                <button
                  onClick={() => handleRetag(false)}
                  disabled={retagging}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  全部重打标
                </button>
                <button
                  onClick={() => handleScrape(false)}
                  disabled={scraping}
                  className="px-3 py-1.5 bg-emerald-700 text-white text-xs rounded font-medium hover:bg-emerald-800 disabled:bg-slate-400"
                >
                  {scraping ? '提交中...' : '抓落地页销量(Shopify)'}
                </button>
                <button
                  onClick={() => handleScrape(true)}
                  disabled={scraping}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  强制重抓
                </button>
                <span className="text-[11px] text-slate-500">24h 内已抓的 domain 默认跳过</span>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="ml-auto px-3 py-1.5 bg-white border border-rose-300 text-rose-600 text-xs rounded font-medium hover:bg-rose-50 disabled:opacity-50"
                >
                  {deleting ? '删除中...' : '删除任务'}
                </button>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
