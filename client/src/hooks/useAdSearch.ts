import { useCallback, useState } from 'react';
import { searchAds } from '../api/sources';
import type { Ad, AdSearchParams } from '../types/ad';

interface State {
  loading: boolean;
  error: string | null;
  ads: Ad[];
  nextCursor: string | null;
  lastParams: AdSearchParams | null;
}

const initial: State = {
  loading: false,
  error: null,
  ads: [],
  nextCursor: null,
  lastParams: null,
};

export function useAdSearch() {
  const [state, setState] = useState<State>(initial);

  const search = useCallback(async (params: AdSearchParams) => {
    setState({ loading: true, error: null, ads: [], nextCursor: null, lastParams: params });
    try {
      const res = await searchAds(params);
      setState({
        loading: false,
        error: null,
        ads: res.data || [],
        nextCursor: res.paging?.cursors?.after || null,
        lastParams: params,
      });
    } catch (e) {
      setState({
        loading: false,
        error: e instanceof Error ? e.message : '搜索失败',
        ads: [],
        nextCursor: null,
        lastParams: params,
      });
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!state.nextCursor || !state.lastParams || state.loading) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await searchAds({ ...state.lastParams, after: state.nextCursor });
      setState((s) => ({
        ...s,
        loading: false,
        ads: [...s.ads, ...(res.data || [])],
        nextCursor: res.paging?.cursors?.after || null,
      }));
    } catch (e) {
      setState((s) => ({
        ...s,
        loading: false,
        error: e instanceof Error ? e.message : '加载更多失败',
      }));
    }
  }, [state.nextCursor, state.lastParams, state.loading]);

  return { ...state, search, loadMore };
}
