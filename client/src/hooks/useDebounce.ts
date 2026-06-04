import { useEffect, useState } from 'react';

// 把快速变化的值(搜索输入、滑块拖动)延迟 delayMs 后再吐出,合并掉中间态,少打很多请求
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
