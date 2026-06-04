import { useCallback, useRef, useState } from 'react';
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
  // 请求版本号:连续搜索时,只让最新一次的响应落地,丢弃先发后到的旧响应
  const reqIdRef = useRef(0);

  const search = useCallback(async (params: AdSearchParams) => {
    const reqId = ++reqIdRef.current;
    setState({ loading: true, error: null, ads: [], nextCursor: null, lastParams: params });
    try {
      const res = await searchAds(params);
      if (reqId !== reqIdRef.current) return; // 已有更新的搜索,丢弃本次结果
      setState({
        loading: false,
        error: null,
        ads: res.data || [],
        nextCursor: res.paging?.cursors?.after || null,
        lastParams: params,
      });
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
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
    const reqId = ++reqIdRef.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await searchAds({ ...state.lastParams, after: state.nextCursor });
      if (reqId !== reqIdRef.current) return; // 期间发生了新搜索,放弃这次翻页
      setState((s) => ({
        ...s,
        loading: false,
        ads: [...s.ads, ...(res.data || [])],
        nextCursor: res.paging?.cursors?.after || null,
      }));
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        error: e instanceof Error ? e.message : '加载更多失败',
      }));
    }
  }, [state.nextCursor, state.lastParams, state.loading]);

  return { ...state, search, loadMore };
}
