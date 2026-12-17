import { useAutoAnimate } from '@formkit/auto-animate/react';
import { QuickAdd, DateTimeField, FieldChoice } from './UI';
import { Choice } from './Choice';
import { useMemo, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Clock, ExternalLink, Sparkles, XCircle } from 'lucide-react';
import { NotificationItem, ReminderItem, ReminderStatus } from '../types/nota';
import { formatDateFull } from '../utils/date';

const repeats = { none: '不重复', daily: '每天', weekly: '每周', monthly: '每月' };
const options = Object.entries(repeats).map(([value, label]) => ({ value, label }));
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
  onCreate: (title: string, time: string, repeat: string) => Promise<unknown>;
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

  const [list] = useAutoAnimate<HTMLDivElement>({ duration: 210 });
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-12">
        <div className="reminder-head flex items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="hidden md:block text-[15px] leading-9 font-semibold tracking-tight text-[var(--nota-text)]">
              提醒中心
            </h1>
            <p className="text-xs text-[var(--nota-text-muted)] mt-0.5">提醒时区 · {timezone}</p>
          </div>
        </div>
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

        <QuickAdd
          kind="提醒"
          create={async (title, data) => {
            const ok = await onCreate(
              title,
              new Date(String(data.get('time'))).toISOString(),
              String(data.get('repeat')),
            );
            if (ok) setTab('upcoming');
            return ok;
          }}
        >
          <DateTimeField name="time" />
          <FieldChoice name="repeat" label="重复频率" options={options} />
        </QuickAdd>
        {timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone && (
          <p className="text-xs mb-3">
            按设备时间设置 · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </p>
        )}
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <Clock className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-2.5 opacity-60" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">
              暂无{tabs.find((t) => t.id === tab)?.label}的提醒
            </div>
            <p className="text-xs text-[var(--nota-text-muted)]">
              {tab === 'upcoming'
                ? '在便签里说出时间，也可以手动添加。'
                : tab === 'triggered'
                  ? '到达提醒时间后，记录会显示在这里。'
                  : '取消后的提醒会保留在这里。'}
            </p>
          </div>
        ) : (
          <div
            ref={list}
            className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] divide-y divide-[var(--nota-border)]"
          >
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
                            <DateTimeField value={editTime} onChange={setEditTime} />
                            <Choice
                              label="修改重复频率"
                              value={repeat || 'none'}
                              options={options}
                              onChange={(v) => setRepeat(v as ReminderItem['repeat'])}
                            />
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
                              className="px-3 py-1 rounded bg-[var(--nota-cta)] enabled:hover:bg-[var(--nota-cta-hover)] text-[var(--nota-cta-fg)] text-xs font-medium"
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
                            <span>{timezone}</span>
                            {rem.sourceNoteId && rem.sourceNoteTitle && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onJumpToNote(rem.sourceNoteId!)}
                                  className="source-link"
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
