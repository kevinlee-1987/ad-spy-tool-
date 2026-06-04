// 全局 401 拦截:任何 /api/* 请求拿到 401(session 过期/失效)时,广播 auth:unauthorized 事件,
// 由 AuthProvider 清空 user → ProtectedRoutes 自动跳 /login。
// 装一次即覆盖所有散落的 fetch 调用,省得逐个改 40+ 处。

export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

let installed = false;

export function installAuthInterceptor() {
  if (installed) return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await orig(input, init);
    if (res.status === 401) {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      // login / signup / me 自己处理 401,不触发全局登出
      if (url.includes('/api/') && !url.includes('/api/auth/')) {
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
      }
    }
    return res;
  };
}
