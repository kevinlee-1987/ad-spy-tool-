import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import zh from './zh.json';
import en from './en.json';

export type Lang = 'zh' | 'en';
const dicts = { zh, en } as const;
const STORAGE_KEY = 'ad_spy_tool.lang';

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

// 把 "已选 {n} 条" + { n: 3 } 渲染成 "已选 3 条"
function interpolate(tpl: string, params?: Record<string, string | number>): string {
  if (!params) return tpl;
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

const I18nContext = createContext<I18nContextValue | null>(null);

function get(obj: unknown, path: string): string | undefined {
  return path.split('.').reduce<unknown>((acc, k) => {
    if (acc && typeof acc === 'object' && k in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[k];
    }
    return undefined;
  }, obj) as string | undefined;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'en' || saved === 'zh' ? saved : 'zh';
  });

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const v = get(dicts[lang], key);
      if (typeof v === 'string') return interpolate(v, params);
      const fallback = get(dicts.zh, key);
      return typeof fallback === 'string' ? interpolate(fallback, params) : key;
    },
    [lang],
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
