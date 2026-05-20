import { useCallback, useEffect, useState } from 'react';
import type { Ad } from '../types/ad';

const STORAGE_KEY = 'ad_spy_tool.favorites';
const EVENT = 'ad-spy-tool:favorites-changed';

function load(): Ad[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persist(list: Ad[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<Ad[]>(() => load());

  useEffect(() => {
    const sync = () => setFavorites(load());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isFavorite = useCallback((id: string) => favorites.some((a) => a.id === id), [favorites]);

  const toggle = useCallback((ad: Ad) => {
    const cur = load();
    const exists = cur.some((a) => a.id === ad.id);
    const next = exists ? cur.filter((a) => a.id !== ad.id) : [ad, ...cur];
    persist(next);
  }, []);

  const remove = useCallback((id: string) => {
    persist(load().filter((a) => a.id !== id));
  }, []);

  const clearAll = useCallback(() => persist([]), []);

  return { favorites, isFavorite, toggle, remove, clearAll };
}
