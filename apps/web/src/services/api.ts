import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useRef } from 'react';
import type { WorkspaceResources } from '../types/nota';
export async function request(k: string, body?: any, key = crypto.randomUUID()) {
  const r = await fetch(
    '/api/' + k,
    body === undefined
      ? {}
      : {
          method: body instanceof Blob ? 'PUT' : 'POST',
          headers: {
            'x-nota': '1',
            'Idempotency-Key': key,
            'Content-Type': body instanceof Blob ? 'application/octet-stream' : 'application/json',
          },
          body: body instanceof Blob ? body : JSON.stringify(body),
        },
  );
  if (r.status === 401 && k === 'user') return null;
  if (!r.ok) throw Error(r.status === 409 ? '操作冲突或邮箱已注册' : '请求失败，请检查输入和网络');
  return r.json();
}
const keys = ['calendar', 'quota', 'notes', 'todos', 'reminders', 'notifications', 'queryHistory'];
export function useResources(error: (msg: string) => void) {
  const cache = useQueryClient();
  const user = useQuery({ queryKey: ['user'], queryFn: () => request('user'), retry: false });
  const uid = user.data?.id;
  const data = useQueries({
    queries: keys.map((k) => ({
      queryKey: [uid, k],
      queryFn: () => request(k),
      enabled: !!uid,
      refetchInterval: k === 'quota' ? 60000 : (false as false),
    })),
  });
  const notifications = data[keys.indexOf('notifications')].data as
    WorkspaceResources['notifications'] | undefined;
  const [since] = useState(Date.now);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (
      !uid ||
      !notifications ||
      localStorage.getItem('nota-local-push:' + uid) !== '1' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    )
      return;
    for (const n of notifications) {
      if (n.readAt || Date.parse(n.createdAt) < since || seen.current.has(n.id)) continue;
      seen.current.add(n.id);
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.showNotification(n.title, { body: n.body, tag: n.id, icon: '/nota.svg' }))
        .catch(() => {});
    }
  }, [notifications, uid, since]);
  function refresh(k: string) {
    cache.invalidateQueries({ queryKey: k === 'user' ? ['user'] : [uid, k] });
  }
  useEffect(() => {
    if (!uid) return;
    const stream = new EventSource('/api/events');
    stream.onmessage = (e) => {
      const { k } = JSON.parse(e.data);
      refresh(k);
      if (k === 'user') refresh('quota');
      if (k === 'notes' || k === 'queryHistory') cache.invalidateQueries({ queryKey: [uid, 'usage'] });
      if (k === 'notes' || k === 'queryHistory') refresh('quota');
    };
    return () => stream.close();
  }, [uid]);
  const mutation = useMutation({
    mutationFn: ([action, ...args]: any[]) => request(action, args),
    onError: (e) => error(e.message),
    onSuccess: (_, [action]) => {
      if (['batch', 'simulatePlan', 'updateEvent', 'createEvent'].includes(action)) {
        cache.invalidateQueries({ queryKey: [uid] });
        refresh('user');
        return;
      }
      refresh(
        action.includes('Todo')
          ? 'todos'
          : action.includes('Reminder')
            ? 'reminders'
            : action.includes('Notification')
              ? 'notifications'
              : action === 'updateUserSettings'
                ? 'user'
                : action === 'ask'
                  ? 'queryHistory'
                  : 'notes',
      );
    },
  });
  return {
    failed: user.isError || data.some((x) => x.isError),
    loading: user.isPending || (uid && data.some((x) => x.isPending)),
    workspace: uid
      ? ({
          user: user.data,
          ...Object.fromEntries(keys.map((k, i) => [k, data[i].data])),
        } as WorkspaceResources)
      : null,
    run: (...args: any[]) => mutation.mutateAsync(args).catch(() => null),
  };
}
