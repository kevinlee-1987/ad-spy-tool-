import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getSettings, saveKey as apiSaveKey, saveDefaultProvider as apiSaveDefault, type ServerSettings, type Provider } from '../api/settings';
import { useAuth } from './useAuth';

interface SettingsCtx {
  settings: ServerSettings | null;
  loading: boolean;
  refresh: () => Promise<void>;
  saveKey: (p: Provider, value: string) => Promise<void>;
  saveDefaultProvider: (p: 'gemini' | 'openai' | 'deepseek') => Promise<void>;
  hasSearchApi: boolean;
  hasMetapi: boolean;
  hasMeta: boolean;
  hasAnyLLM: boolean;
  activeProvider: 'gemini' | 'openai' | 'deepseek' | null;
}

const Ctx = createContext<SettingsCtx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<ServerSettings | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setSettings(null);
      return;
    }
    setLoading(true);
    try {
      const s = await getSettings();
      setSettings(s);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const saveKey = useCallback(async (p: Provider, value: string) => {
    await apiSaveKey(p, value);
    await refresh();
  }, [refresh]);

  const saveDefaultProvider = useCallback(async (p: 'gemini' | 'openai' | 'deepseek') => {
    await apiSaveDefault(p);
    await refresh();
  }, [refresh]);

  const hasSearchApi = !!settings?.has.searchapi;
  const hasMetapi = !!settings?.has.metapi;
  const hasMeta = !!settings?.has.meta;
  const hasAnyLLM = !!settings && (settings.has.gemini || settings.has.openai || settings.has.deepseek);

  // 当前生效的 provider:用户默认的(如果有 key),否则按优先级找一个有 key 的
  let activeProvider: 'gemini' | 'openai' | 'deepseek' | null = null;
  if (settings) {
    const pref = settings.default_llm_provider;
    if (settings.has[pref]) activeProvider = pref;
    else {
      for (const p of ['gemini', 'openai', 'deepseek'] as const) {
        if (settings.has[p]) { activeProvider = p; break; }
      }
    }
  }

  return (
    <Ctx.Provider value={{ settings, loading, refresh, saveKey, saveDefaultProvider, hasSearchApi, hasMetapi, hasMeta, hasAnyLLM, activeProvider }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings must be inside <SettingsProvider>');
  return v;
}
