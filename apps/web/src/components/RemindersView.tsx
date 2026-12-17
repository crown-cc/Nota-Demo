import { useMemo, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Clock, ExternalLink, Sparkles, XCircle } from 'lucide-react';
import { NotificationItem, ReminderItem, ReminderStatus } from '../types/nota';
import { formatDateFull } from '../utils/date';

const repeats = { none: '不重复', daily: '每天', weekly: '每周', monthly: '每月' };
const options = Object.entries(repeats).map(([key, label]) => (
  <option key={key} value={key}>
    {label}
  </option>
));
interface RemindersViewProps {
  reminders: ReminderItem[];
  notifications: NotificationItem[];
  timezone: string;
  onUpdateReminder: (
    reminderId: string,
    patch: Partial<Pick<ReminderItem, 'title' | 'remindAt' | 'status' | 'repeat'>>,
  ) => void;
  onJumpToNote: (noteId: string) => void;
  onMarkNotificationRead: (notificationId: string) => void;
  onCreate: (title: string, time: string, repeat: string) => void;
}

export function RemindersView({
  reminders,
  notifications,
  timezone,
  onUpdateReminder,
  onJumpToNote,
  onMarkNotificationRead,
  onCreate,
}: RemindersViewProps) {
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<ReminderStatus>('upcoming');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [repeat, setRepeat] = useState<ReminderItem['repeat']>('none');
  const [editTime, setEditTime] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const filtered = useMemo(() => reminders.filter((r) => r.status === tab), [reminders, tab]);

  const counts = useMemo(
    () => ({
      upcoming: reminders.filter((r) => r.status === 'upcoming').length,
      triggered: reminders.filter((r) => r.status === 'triggered').length,
      cancelled: reminders.filter((r) => r.status === 'cancelled').length,
    }),
    [reminders],
  );

  const tabs: { id: ReminderStatus; label: string; count: number }[] = [
    { id: 'upcoming', label: '即将触发', count: counts.upcoming },
    { id: 'triggered', label: '已触发', count: counts.triggered },
    { id: 'cancelled', label: '已取消', count: counts.cancelled },
  ];

  const startEdit = (rem: ReminderItem) => {
    setRepeat(rem.repeat || 'none');
    setEditingId(rem.id);
    setEditTitle(rem.title);
    const d = new Date(rem.remindAt);
    setEditTime(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="hidden md:block text-[15px] leading-9 font-semibold tracking-tight text-[var(--nota-text)]">
              提醒与通知
            </h1>
            <p className="text-xs text-[var(--nota-text-muted)] mt-0.5">
              到期后在通知中心查看 · {timezone}
            </p>
          </div>
          <button
            className="rounded-lg text-sm text-[var(--nota-accent)] bg-[var(--nota-accent-soft)] px-3 py-2 shrink-0"
            aria-expanded={creating}
            onClick={() => setCreating(!creating)}
          >
            {creating ? '取消' : '＋ 新建提醒'}
          </button>
        </div>
        {creating && (
          <form
            className="rounded-xl bg-[var(--nota-surface)] p-4 space-y-3 mb-4 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const title = String(f.get('title')).trim();
              if (!title) return;
              onCreate(title, new Date(String(f.get('time'))).toISOString(), String(f.get('repeat')));
              setCreating(false);
              setTab('upcoming');
            }}
          >
            <input
              autoFocus
              name="title"
              required
              pattern=".*\S.*"
              aria-label="提醒内容"
              placeholder="需要提醒什么？"
              className="w-full p-2 rounded-lg bg-[var(--nota-bg)]"
            />
            <label className="block text-xs text-[var(--nota-text-muted)]">
              设备时间 · {Intl.DateTimeFormat().resolvedOptions().timeZone}
              <input
                type="datetime-local"
                required
                name="time"
                className="block w-full mt-2 p-2 rounded-lg bg-[var(--nota-bg)]"
              />
            </label>
            <select
              name="repeat"
              aria-label="重复频率"
              className="w-full rounded-lg p-2 bg-[var(--nota-bg)]"
            >
              {options}
            </select>
            <button className="w-full rounded-lg p-2 bg-[var(--nota-cta)] text-[var(--nota-cta-fg)]">
              创建提醒
            </button>
          </form>
        )}
        {/* Status Tabs */}
        <div className="section-tabs">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={active}>
                <span>{t.label}</span>
                <span className="font-mono-tabular text-[11px] text-[var(--nota-text-muted)]">
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <Clock className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-2.5 opacity-60" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">
              暂无{tabs.find((t) => t.id === tab)?.label}的提醒
            </div>
            <p className="text-xs text-[var(--nota-text-muted)]">
              在便签里说出提醒时间，或点击上方新建提醒。
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] divide-y divide-[var(--nota-border)]">
            {filtered.map((rem) => {
              const linkedNotif = notifications.find((n) => n.reminderId === rem.id);
              const isEditing = editingId === rem.id;
              return (
                <div
                  key={rem.id}
                  className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="mt-0.5 shrink-0">
                      {rem.status === 'upcoming' ? (
                        <Clock className="w-4 h-4 text-[var(--nota-accent)]" />
                      ) : rem.status === 'triggered' ? (
                        <Bell className="w-4 h-4 text-[var(--nota-success)]" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[var(--nota-text-muted)]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-[var(--nota-accent)] bg-[var(--nota-bg)] text-[var(--nota-text)]"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="datetime-local"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="px-2 py-1 text-xs font-mono-tabular rounded border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)]"
                            />
                            <select
                              aria-label="修改重复频率"
                              value={repeat}
                              onChange={(e) => setRepeat(e.target.value as ReminderItem['repeat'])}
                            >
                              {options}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (editTitle.trim() && editTime) {
                                  onUpdateReminder(rem.id, {
                                    repeat,
                                    title: editTitle.trim(),
                                    remindAt: new Date(editTime).toISOString(),
                                  });
                                }
                                setEditingId(null);
                              }}
                              className="px-3 py-1 rounded bg-[var(--nota-cta)] text-[var(--nota-cta-fg)] text-xs font-medium"
                            >
                              保存
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded text-xs text-[var(--nota-text-muted)]"
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            className={`text-sm font-medium ${
                              rem.status === 'cancelled'
                                ? 'line-through text-[var(--nota-text-muted)]'
                                : 'text-[var(--nota-text)]'
                            }`}
                          >
                            {rem.title}{' '}
                            {rem.repeat && rem.repeat !== 'none' && ' · ' + repeats[rem.repeat]}{' '}
                            {rem.eventId && ' · 关联日程'}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--nota-text-muted)]">
                            <span className="font-mono-tabular text-[var(--nota-text-secondary)]">
                              {formatDateFull(rem.remindAt, timezone)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{rem.timezone}</span>
                            {rem.sourceNoteId && rem.sourceNoteTitle && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => onJumpToNote(rem.sourceNoteId!)}
                                  className="inline-flex items-center gap-1 text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:underline truncate max-w-[260px]"
                                >
                                  <span className="truncate">来源：{rem.sourceNoteTitle}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </button>
                              </>
                            )}
                          </div>

                          {rem.sourceExcerpt && (
                            <p className="mt-1.5 text-xs text-[var(--nota-text-muted)] line-clamp-1">
                              原文摘录：「{rem.sourceExcerpt}」
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                      {rem.status === 'upcoming' && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(rem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--nota-border)] text-xs text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] whitespace-nowrap"
                          >
                            <Calendar className="w-3 h-3" />
                            <span>编辑</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateReminder(rem.id, { status: 'cancelled' })}
                            className="px-2.5 py-1 rounded-md text-xs text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)] whitespace-nowrap"
                          >
                            取消提醒
                          </button>
                        </>
                      )}

                      {rem.status === 'triggered' && linkedNotif && !linkedNotif.readAt && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(linkedNotif.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--nota-border)] text-xs font-medium text-[var(--nota-accent)] hover:bg-[var(--nota-accent-soft)] whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>标为已读</span>
                        </button>
                      )}

                      {rem.status === 'triggered' && (!linkedNotif || linkedNotif.readAt) && (
                        <span className="text-xs text-[var(--nota-text-muted)]">已阅</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
