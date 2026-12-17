import { useEffect, useState } from 'react';
import { request } from './api';
import type { AudioAsset } from '../types/nota';
type Draft = {
  key: string;
  user: string;
  source: 'text' | 'voice' | 'upload';
  rawText: string;
  blob?: Blob;
  audio?: AudioAsset;
  preview?: boolean;
  queued?: boolean;
};
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open('nota-capture', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('drafts', { keyPath: 'key' });
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
async function transact(fn: (store: IDBObjectStore) => IDBRequest) {
  const db = await database;
  return new Promise<any>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite');
    const req = fn(tx.objectStore('drafts'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const discard = (key: string) => transact((store) => store.delete(key));
export function backup(
  user: string,
  key: string,
  blob: Blob,
  durationSec: number,
  waveformPeaks: number[],
) {
  const rawText = '录音.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
  return transact((store) =>
    store.put({
      user,
      key,
      blob,
      rawText,
      source: 'voice',
      preview: true,
      audio: { fileName: rawText, id: key, mimeType: blob.type, durationSec, waveformPeaks },
    }),
  );
}
export function useCapture(user: string, open: (id: string) => void) {
  const [failed, setFailed] = useState<Draft[]>([]);
  const [message, setMessage] = useState('');
  async function list() {
    return ((await transact((s) => s.getAll())) as Draft[]).filter((d) => d.user === user);
  }
  async function send(d: Draft) {
    try {
      d.queued = true;
      await transact((s) => s.put(d));
      if (!navigator.onLine) throw Error('offline');
      if ((await request('user'))?.id !== user) throw Error('account changed');
      if (d.blob) await request('audio/' + d.key, d.blob);
      const id = await request(
        'create',
        [{ source: d.source, rawText: d.rawText, audio: d.audio }],
        d.key as ReturnType<typeof crypto.randomUUID>,
      );
      await discard(d.key);
      setFailed((rows) => rows.filter((x) => x.key !== d.key));
      open(id);
    } catch {
      setFailed((rows) => [...rows.filter((x) => x.key !== d.key), d]);
      setMessage(navigator.onLine ? '提交失败，请重试' : '已离线保存，联网后提交');
    }
  }
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function flush() {
      const drafts = await list();
      if (cancelled) return;
      setFailed(drafts);
      for (const draft of drafts)
        if (!cancelled && draft.queued && !draft.preview && navigator.onLine) await send(draft);
    }
    const sync = () => flush().catch(() => setMessage('浏览器本地存储不可用'));
    sync();
    window.addEventListener('online', sync);
    return () => {
      cancelled = true;
      window.removeEventListener('online', sync);
    };
  }, [user]);
  return {
    message,
    failed,
    retry: (d: Draft) => send({ ...d, preview: false }),
    remove: async (d: Draft) => {
      await discard(d.key);
      setFailed((rows) => rows.filter((x) => x.key !== d.key));
    },
    text: (rawText: string) => send({ key: crypto.randomUUID(), user, source: 'text', rawText }),
    audio: async ({ audio, source }: { audio: AudioAsset; source: 'voice' | 'upload' }) => {
      const key = source === 'voice' ? audio.id : crypto.randomUUID();
      const blob = await (await fetch(audio.objectUrl!)).blob();
      URL.revokeObjectURL(audio.objectUrl!);
      return send({
        key,
        user,
        source,
        rawText: audio.fileName,
        audio: { ...audio, id: key, objectUrl: undefined },
        blob,
      });
    },
  };
}
