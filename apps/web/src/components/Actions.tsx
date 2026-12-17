import { Sparkles, CornerDownLeft, CalendarDays, ListChecks, Search } from 'lucide-react';
import { useRef } from 'react';
import { Button, Tick, Modal, useConfirm } from './UI';
import { Choice } from './Choice';
import { useEffect, useState } from 'react';
import { request } from '../services/api';
import type { Run } from './CalendarView';
import type { NoteItem } from '../types/nota';

export function Plan({ pro, run }: { pro: boolean; run: Run }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4 flex items-center justify-between text-xs gap-2">
      <span>Nota Pro · $6.99 / 月 · 模拟订阅</span>
      <button className="nota-action" onClick={() => setShow(true)}>
        {pro ? '恢复 Free' : '升级 Pro'}
      </button>
      {show && (
        <Modal title={pro ? '恢复 Free 方案？' : '确认模拟开通 Pro？'} onClose={() => setShow(false)}>
          <p>
            {pro
              ? '立即恢复每日 10 次限制，保留今天已用的 Free 次数。'
              : '每月 $6.99，本次模拟不会扣款或续费。开通后不限每日 AI 次数，直到手动恢复 Free。'}
          </p>
          <div className="ui-actions">
            <Button tone="quiet" onClick={() => setShow(false)}>
              取消
            </Button>
            <button
              disabled={busy}
              className="nota-action"
              onClick={async () => {
                setBusy(true);
                if (await run('simulatePlan', pro ? 'free' : 'pro', true)) setShow(false);
                setBusy(false);
              }}
            >
              {pro ? '确认恢复' : '确认模拟开通'}
            </button>
          </div>
        </Modal>
      )}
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
    <div className="push-settings flex items-center justify-between gap-4 text-sm">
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
  const editor = useRef<HTMLTextAreaElement>(null);
  const history = notes.filter((n) => n.assistant);
  const [context, setContext] = useState('');
  const id = parent?.id || context;
  return (
    <>
      {!parent && (
        <>
          <h1 className="hidden md:block">AI 助手</h1>
          <div className="query-lead">
            <Sparkles />
            <h2>今天想安排什么？</h2>
            <p>查询便签，或直接创建、修改和取消事项</p>
          </div>
        </>
      )}
      <form
        className="nota-form assistant-form"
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
            <Choice
              label="对话上下文"
              value={context}
              onChange={setContext}
              options={[
                { label: '新对话', value: '' },
                ...history.map((n) => ({ label: '继续 · ' + n.title, value: n.id })),
              ]}
            />
          </>
        )}
        <textarea
          ref={editor}
          aria-label={parent ? '继续对话内容' : '助手指令'}
          rows={parent ? 2 : 3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={id ? '继续追问或调整，例如再提前半小时' : '输入问题，或告诉我需要做什么…'}
        />
        <div className="flex justify-between items-center gap-2">
          <small className="opacity-60">{id ? '承接上文 · ' : ''}保存为便签</small>
          <button disabled={busy || !text.trim()} className="nota-action">
            {busy ? '提交中…' : id ? '继续对话' : '发送给助手'}
          </button>
        </div>
      </form>
      {!parent && (
        <section className="starter">
          <h2>试试这样说</h2>
          {[
            { icon: CalendarDays, q: '明天下午三点安排评审，提前半小时提醒我' },
            { icon: ListChecks, q: '把整理会议纪要和确认报价加入待办' },
            { icon: Search, q: '上周的便签里提到了哪些项目？' },
          ].map(({ icon: Icon, q }) => (
            <button
              key={q}
              onClick={() => {
                setText(q);
                editor.current?.focus();
              }}
            >
              <Icon size={17} />
              <span>{q}</span>
              <CornerDownLeft size={14} />
            </button>
          ))}
        </section>
      )}
      {!parent && history.length > 0 && <h2 className="section-label">最近对话</h2>}
      {!parent &&
        history.map((n) => (
          <button
            key={n.id}
            onClick={() => open(n.id)}
            className="assistant-entry block w-full text-left p-4 bg-[var(--nota-surface)] rounded-xl"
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
  const ask = useConfirm();
  const [selection, set] = useState<string[] | null>(null);
  const ids = items.map((i) => i.id);
  const chosen = selection?.filter((id) => ids.includes(id)) || [];
  const notes = kind === 'notes';
  async function apply(mode: string) {
    if (
      !chosen.length ||
      (mode.startsWith('delete') && !(await ask('永久删除选中的 ' + chosen.length + ' 项？')))
    )
      return;
    if (await run('batch', mode, chosen)) set(null);
  }
  function toggle(id: string) {
    set(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(0, 500));
  }
  const archived = items.filter((i) => chosen.includes(i.id)).every((i) => i.archived);
  return {
    selecting: !!selection,
    toggle,
    bar: (items.length > 0 || selection) && (
      <div className="batch-bar" data-active={!!selection}>
        {selection && (
          <>
            <button
              onClick={() => set(chosen.length === Math.min(ids.length, 500) ? [] : ids.slice(0, 500))}
            >
              {chosen.length === Math.min(ids.length, 500) && chosen.length ? '取消全选' : '全选'} ·{' '}
              {chosen.length}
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
        <Tick
          selecting
          label={'选择 ' + item.title}
          checked={chosen.includes(item.id)}
          toggle={() => toggle(item.id)}
        />
      ),
  };
}
