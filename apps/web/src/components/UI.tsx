import {
  useRef,
  useState,
  useEffect,
  createContext,
  useContext,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react';
import { CalendarDays, Plus, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Choice } from './Choice';

export function Button({
  tone = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'quiet' | 'danger' | 'plain' }) {
  return <button type="button" className={'ui-button ' + className} data-tone={tone} {...props} />;
}
export function Tick({
  checked,
  label,
  toggle,
  selecting = false,
}: {
  checked: boolean;
  label: string;
  toggle: () => void;
  selecting?: boolean;
}) {
  return (
    <button
      type="button"
      className="ui-tick"
      role="checkbox"
      aria-label={label}
      aria-checked={checked}
      data-selecting={selecting}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
    >
      <span>{checked && <Check size={13} strokeWidth={3} />}</span>
    </button>
  );
}
export function Drawer({
  open,
  side,
  title,
  children,
  onClose,
}: {
  open: boolean;
  side: 'left' | 'right';
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (open) {
      el.showModal();
      el.focus({ preventScroll: true });
    } else el.close();
  }, [open]);
  return (
    <dialog
      className="ui-drawer"
      autoFocus
      data-side={side}
      aria-label={title}
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className="nota-modal"
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="ui-panel">
        <div className="ui-panel-head">
          <h2>{title}</h2>
          <Button tone="plain" aria-label="关闭弹窗" onClick={onClose}>
            <X size={18} />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
type Question = { title: string; action: string; resolve: (ok: boolean) => void };
const ConfirmContext = createContext<(title: string, action?: string) => Promise<boolean>>(
  async () => false,
);
export const useConfirm = () => useContext(ConfirmContext);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [q, set] = useState<Question | null>(null);
  function answer(ok: boolean) {
    q?.resolve(ok);
    set(null);
  }
  return (
    <ConfirmContext.Provider
      value={(title, action = '确认删除') => new Promise((resolve) => set({ title, action, resolve }))}
    >
      {children}
      {q && (
        <Modal title={q.title} onClose={() => answer(false)}>
          <div className="ui-actions">
            <Button tone="quiet" onClick={() => answer(false)}>
              返回
            </Button>
            <Button tone="danger" onClick={() => answer(true)}>
              {q.action}
            </Button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function FieldChoice({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: { label: string; value: string }[];
}) {
  const [value, set] = useState(options[0].value);
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Choice label={label} options={options} value={value} onChange={set} />
    </>
  );
}
const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const numbers = (n: number) => Array.from({ length: n }, (_, i) => ({ value: pad(i), label: pad(i) }));
const hours = numbers(24),
  minutes = numbers(60);
export function DateTimeField({
  name,
  value,
  defaultValue,
  onChange,
  clearable,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  clearable?: boolean;
}) {
  const [saved, setSaved] = useState(() => {
    const d = new Date(Date.now() + 3600000);
    return defaultValue ?? dateKey(d) + 'T' + pad(d.getHours()) + ':00';
  });
  const current = value ?? saved;
  const [draft, setDraft] = useState('');
  const [month, setMonth] = useState(new Date());
  const y = month.getFullYear(),
    m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const [day, time] = draft.split('T');
  function save(v: string) {
    setSaved(v);
    onChange?.(v);
    setDraft('');
  }
  return (
    <div className="ui-date">
      {name && <input type="hidden" name={name} value={current} />}
      <Button
        tone="quiet"
        aria-label={'选择日期和时间 ' + current}
        onClick={() => {
          setDraft(current || dateKey(new Date()) + 'T09:00');
          setMonth(current ? new Date(current) : new Date());
        }}
      >
        <CalendarDays size={16} />
        {current.replace('T', ' ') || '设置截止时间'}
      </Button>
      {draft && (
        <Modal title="选择日期和时间" onClose={() => setDraft('')}>
          <div className="ui-month">
            <Button tone="plain" aria-label="上个月" onClick={() => setMonth(new Date(y, m - 1, 1))}>
              <ChevronLeft size={17} />
            </Button>
            <strong>
              {y} 年 {m + 1} 月
            </strong>
            <Button tone="plain" aria-label="下个月" onClick={() => setMonth(new Date(y, m + 1, 1))}>
              <ChevronRight size={17} />
            </Button>
          </div>
          <div className="ui-days">
            {Array.from('一二三四五六日').map((x) => (
              <small key={x}>{x}</small>
            ))}
            {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
              const id = dateKey(new Date(y, m, i + 1));
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={id}
                  aria-pressed={id === day}
                  style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                  onClick={() => setDraft(id + 'T' + time)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="ui-time">
            <span>设备时间</span>
            <Choice
              label="小时"
              value={time.slice(0, 2)}
              options={hours}
              onChange={(v) => setDraft(day + 'T' + v + time.slice(2))}
            />
            <b>:</b>
            <Choice
              label="分钟"
              value={time.slice(3, 5)}
              options={minutes}
              onChange={(v) => setDraft(day + 'T' + time.slice(0, 3) + v)}
            />
          </div>
          <div className="ui-actions">
            {clearable && (
              <Button tone="plain" onClick={() => save('')}>
                清除
              </Button>
            )}
            <Button tone="quiet" onClick={() => setDraft('')}>
              取消
            </Button>
            <Button disabled={!day.startsWith(dateKey(month).slice(0, 7))} onClick={() => save(draft)}>
              确定
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function QuickAdd({
  kind,
  children,
  create,
}: {
  kind: '待办' | '提醒';
  children: ReactNode;
  create: (title: string, data: FormData) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, reset] = useState(0);
  return (
    <form
      className="quick-add mb-5 flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() || busy) return;
        setBusy(true);
        try {
          if (await create(title.trim(), new FormData(e.currentTarget))) {
            setTitle('');
            reset((n) => n + 1);
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="quick-title flex items-center gap-2 px-1">
        <Plus size={16} className="text-[var(--nota-text-muted)] shrink-0" />
        <input
          aria-label={kind + '内容'}
          disabled={busy}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={'添加一条' + kind + '…'}
          className="flex-1 bg-transparent text-sm placeholder:text-[var(--nota-caption)] focus:outline-none"
        />
      </div>
      <div key={revision} className="quick-options flex items-center gap-2 flex-wrap">
        {children}
        <button type="submit" disabled={busy || !title.trim()} className="nota-action">
          {busy ? '添加中…' : '添加'}
        </button>
      </div>
    </form>
  );
}
