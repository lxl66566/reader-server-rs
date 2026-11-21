// 断网判定与"网络优先、写穿缓存、断网回退"的统一读取模式。

import { createSignal } from 'solid-js';

import { ApiError } from '../api/client';

/** navigator.onLine 跟踪信号：online/offline 事件驱动 */
export function createOnlineSignal(): () => boolean {
  const [online, setOnline] = createSignal(navigator.onLine);
  window.addEventListener('online', () => setOnline(true));
  window.addEventListener('offline', () => setOnline(false));
  return online;
}

/** 本地存储配额耗尽（IDB put 抛 QuotaExceededError） */
export function isQuotaError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'QuotaExceededError';
}

/** 服务端不可用：网络层失败或 5xx 响应（含反代 502/503/504），本地缓存可信回退 */
export function isServerUnavailable(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status >= 500);
}
