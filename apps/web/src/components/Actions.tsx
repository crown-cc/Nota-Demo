import { useEffect, useRef, useState } from 'react';
import { request } from '../services/api';
import type { Run } from './CalendarView';
import type { NoteItem } from '../types/nota';

export function Plan({ pro, run }: { pro: boolean; run: Run }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4 flex items-center justify-between text-xs gap-2">
      <span>Nota Pro · $6.99 / 月 · 模拟订阅</span>
      <button className="nota-action" onClick={() => dialog.current?.showModal()}>
        {pro ? '恢复 Free' : '升级 Pro'}
      </button>
      <dialog className="nota-modal" ref={dialog}>
        <div className="nota-form">
          <h2 className="font-semibold text-lg">{pro ? '恢复 Free 方案？' : '确认模拟开通 Pro？'}</h2>
          <p>
            {pro
              ? '立即恢复每日 10 次限制，保留今天已用的 Free 次数。'
              : '每月 $6.99，本次模拟不会扣款或续费。开通后不限每日 AI 次数，直到手动恢复 Free。'}
          </p>
          <div className="flex justify-end gap-4">
            <button onClick={() => dialog.current?.close()}>取消</button>
            <button
              disabled={busy}
              className="nota-action"
              onClick={async () => {
                setBusy(true);
                if (await run('simulatePlan', pro ? 'free' : 'pro', true)) dialog.current?.close();
                setBusy(false);
              }}
            >
              {pro ? '确认恢复' : '确认模拟开通'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
export function PushSettings({ uid }: { uid: string }) {
  const fallback = 'nota-local-push:' + uid;
  const localMessage = '推送服务不可用，已改用页面打开期间的系统通知。';
  const [local, setLocal] = useState(() => localStorage.getItem(fallback) === '1');
  const [enabled, setEnabled] = useState(false),
    [msg, message] = useState('允许浏览器在页面关闭后推送到期提醒。'),
    [busy, setBusy] = useState(false);
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  useEffect(() => {
    if (supported)
      request('pushEnabled')
        .then(setEnabled)
        .catch(() => message('无法获取订阅状态'));
  }, []);
  async function toggle() {
    setBusy(true);
    try {
      if (local) {
        localStorage.removeItem(fallback);
        setLocal(false);
        message('已关闭系统通知');
        return;
      }
      if (!enabled && (await Notification.requestPermission()) !== 'granted') {
        message('请在浏览器站点设置中允许通知。');
        return;
      }
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (enabled) {
        await request('subscribe', [null]);
        await sub?.unsubscribe();
      } else {
        const key = await request('pushKey');
        const device =
          sub || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
        await request('subscribe', [device]);
      }
      setEnabled(!enabled);
      message(enabled ? '已关闭系统通知，保留站内提醒。' : '系统通知已开启，退出登录后停止推送。');
    } catch {
      if (!enabled && Notification.permission === 'granted') {
        localStorage.setItem(fallback, '1');
        setLocal(true);
      } else message('无法更新通知，请检查权限与网络。站内提醒仍然有效。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <div>
        浏览器系统通知
        <p className="text-xs opacity-70 mt-1">
          {supported ? (local ? localMessage : msg) : '此浏览器或连接不支持 Web Push。'}
        </p>
      </div>
      {supported && (
        <button className="nota-action shrink-0" disabled={busy} onClick={toggle}>
          {busy ? '连接中…' : enabled || local ? '关闭通知' : '开启通知'}
        </button>
      )}
    </div>
  );
}
export function Assistant({
  notes,
  run,
  open,
  parent,
}: {
  notes: NoteItem[];
  run: Run;
  open: (id: string) => void;
  parent?: NoteItem;
}) {
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false);
  const history = notes.filter((n) => n.assistant);
  const [context, setContext] = useState('');
  const id = parent?.id || context;
  return (
    <>
      <form
        className="nota-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          setBusy(true);
          const result = await run('create', {
            source: 'text',
            rawText: text.trim(),
            assistant: true,
            parentId: id || undefined,
          });
          setBusy(false);
          if (result) {
            setText('');
            open(result);
          }
        }}
      >
        {!parent && (
          <>
            <h1 className="text-lg font-semibold">AI 助手</h1>
            <p className="text-xs opacity-70">
              查询历史便签，创建、修改或取消日程、提醒和待办。明确的操作会直接执行。
            </p>
            <select value={context} onChange={(e) => setContext(e.target.value)} aria-label="对话上下文">
              <option value="">新对话</option>
              {history.map((n) => (
                <option key={n.id} value={n.id}>
                  继续 · {n.title}
                </option>
              ))}
            </select>
          </>
        )}
        <textarea
          rows={parent ? 2 : 4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            id ? '继续追问或调整，例如再提前半小时' : '例如明天 15 点安排评审，提前 30 分钟提醒我'
          }
        />
        <div className="flex justify-between items-center gap-2">
          <small className="opacity-60">{id ? '承接上文 · ' : ''}保存为便签</small>
          <button disabled={busy || !text.trim()} className="nota-action">
            {busy ? '提交中…' : id ? '继续对话' : '发送给助手'}
          </button>
        </div>
      </form>
      {!parent &&
        history.map((n) => (
          <button
            key={n.id}
            onClick={() => open(n.id)}
            className="block w-full text-left p-4 bg-[var(--nota-surface)] rounded-xl"
          >
            <strong>{n.rawText}</strong>
            <p className="mt-2 text-sm opacity-70">{n.summary || n.title}</p>
          </button>
        ))}
    </>
  );
}
export function useBatch(
  items: { id: string; title: string; archived?: boolean }[],
  kind: 'todos' | 'notes',
  run: Run,
) {
  const [selection, set] = useState<string[] | null>(null);
  const ids = items.map((i) => i.id);
  const chosen = selection?.filter((id) => ids.includes(id)) || [];
  const notes = kind === 'notes';
  async function apply(mode: string) {
    if (
      !chosen.length ||
      (mode.startsWith('delete') && !confirm('永久删除选中的 ' + chosen.length + ' 项？'))
    )
      return;
    if (await run('batch', mode, chosen)) set(null);
  }
  const archived = items.filter((i) => chosen.includes(i.id)).every((i) => i.archived);
  return {
    bar: items.length > 0 && (
      <div className="flex justify-end flex-wrap gap-3 text-xs mb-3 items-center">
        {selection && (
          <>
            <button onClick={() => set(chosen.length === ids.length ? [] : ids.slice(0, 500))}>
              全选 · {chosen.length}
            </button>
            <button
              disabled={!chosen.length}
              onClick={() => apply(notes ? (archived ? 'unarchive' : 'archive') : 'complete')}
            >
              {notes ? (archived && chosen.length ? '取消归档' : '归档') : '完成'}
            </button>
            <button
              disabled={!chosen.length}
              className="text-[var(--nota-danger)]"
              onClick={() => apply(notes ? 'deleteNotes' : 'deleteTodos')}
            >
              删除
            </button>
          </>
        )}
        <button onClick={() => set(selection ? null : [])}>{selection ? '退出多选' : '批量操作'}</button>
      </div>
    ),
    check: (item: { id: string; title: string }) =>
      selection && (
        <input
          aria-label={'选择 ' + item.title}
          type="checkbox"
          className="mr-2"
          checked={chosen.includes(item.id)}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) =>
            set(e.target.checked ? [...chosen, item.id] : chosen.filter((x) => x !== item.id))
          }
        />
      ),
  };
}
