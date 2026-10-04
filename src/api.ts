import { useCallback, useEffect, useRef, useState } from 'react';
let csrf = '';
export const setCsrf = (value: string) => {
  csrf = value;
};
export function url(path: string, params: Record<string, unknown> = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) q.set(k, String(v));
  return `/api/${path}${q.size ? '?' + q : ''}`;
}
export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch(path.startsWith('/api/') ? path : `/api/${path}`, {
    credentials: 'same-origin',
    method: options.method || 'GET',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal ?? AbortSignal.timeout(20000),
  });
  const body = await response
    .json()
    .catch(() => ({ error: 'The server returned an unexpected response.' }));
  if (!response.ok) {
    if (response.status === 401 && !path.includes('auth/'))
      window.dispatchEvent(new Event('session-expired'));
    throw new Error(body.error || 'Something went wrong. Please try again.');
  }
  return body;
}
export function useData<T = any>(path: string | null, poll = true) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(!!path),
    [revision, setRevision] = useState(0);
  const current = useRef(path);
  current.current = path;
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    if (!path) {
      setData(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api<T>(path, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]) })
      .then((value) => {
        if (!controller.signal.aborted) {
          setData(value);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(
            e.name === 'TimeoutError' ? 'The connection timed out. Please try again.' : e.message,
          );
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [path, revision]);
  useEffect(() => {
    if (!path || !poll) return;
    const focus = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', focus);
    const timer = setInterval(focus, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [path, poll, refresh]);
  return { data, error, loading, refresh };
}
