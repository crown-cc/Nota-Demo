import { DateTimeField, FieldChoice, useConfirm } from './UI';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { WorkspaceResources, CalendarEntry } from '../types/nota';
import { formatTimeShort } from '../utils/date';

export type Run = (action: string, ...args: any[]) => Promise<any>;
const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
export function CalendarView({
  data,
  run,
  go,
}: {
  data: WorkspaceResources;
  run: Run;
  go: (page: string) => void;
}) {
  const ask = useConfirm();
  const zone = data.user.timezone;
  const local = (time: string) => new Date(time).toLocaleDateString('sv-SE', { timeZone: zone });
  const today = local(new Date().toISOString());
  const [day, setDay] = useState(() => {
    const date = new URLSearchParams(location.search).get('date');
    return date && /^\d{4}-\d\d-\d\d$/.test(date) ? date : today;
  });
  const [edit, setEdit] = useState<CalendarEntry | null | undefined>();
  const [y, m] = day.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const rows = [
    ...data.calendar
      .filter((x) => x.status === 'scheduled')
      .map((x) => ({ kind: '日程', time: x.startAt, x })),
    ...data.todos
      .filter((x) => x.dueAt && x.status === 'pending')
      .map((x) => ({ kind: '待办', time: x.dueAt!, x })),
    ...data.reminders
      .filter((x) => x.status === 'upcoming')
      .map((x) => ({ kind: '提醒', time: x.remindAt, x })),
  ]
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    .map((r) => ({ ...r, date: local(r.time) }));
  const selected = rows.filter((r) => r.date === day);
  function select(date: string) {
    setDay(date);
    setEdit(undefined);
  }
  const start = edit ? new Date(edit.startAt) : null;
  return (
    <div className="flex-1 overflow-auto min-w-0 text-sm">
      <div className="max-w-3xl mx-auto p-4 md:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <h1 className="font-semibold text-lg mr-auto">
            {y} 年 {m} 月
          </h1>
          <button aria-label="上个月" onClick={() => select(key(new Date(y, m - 2, 1)))}>
            <ChevronLeft size={17} />
          </button>
          <button onClick={() => select(today)}>今天</button>
          <button aria-label="下个月" onClick={() => select(key(new Date(y, m, 1)))}>
            <ChevronRight size={17} />
          </button>
        </div>
        <div className="calendar-grid grid grid-cols-7 bg-[var(--nota-surface)] rounded-xl p-2 gap-1">
          {Array.from('一二三四五六日').map((d) => (
            <span className="text-center py-2 text-xs opacity-60" key={d}>
              {d}
            </span>
          ))}
          {Array.from({ length: Math.ceil((offset + new Date(y, m, 0).getDate()) / 7) * 7 }, (_, i) => {
            const date = new Date(y, m - 1, i - offset + 1),
              id = key(date),
              items = rows.filter((r) => r.date === id);
            return (
              <button
                key={id}
                aria-label={id + ' · ' + items.length + ' 项'}
                aria-pressed={day === id}
                onClick={() => select(id)}
                className={
                  'min-w-0 h-14 md:h-20 flex flex-col gap-1 items-center justify-center rounded-lg ' +
                  (day === id
                    ? 'bg-[var(--nota-cta)] text-[var(--nota-cta-fg)]'
                    : 'hover:bg-[var(--nota-bg)]') +
                  (date.getMonth() !== m - 1 ? ' opacity-40' : '')
                }
              >
                <span className={today === id ? 'underline underline-offset-4 font-bold' : ''}>
                  {date.getDate()}
                </span>
                <span className="text-[11px] truncate w-full px-1 h-4">
                  {items.length > 0 && (
                    <>
                      <span className="hidden md:inline">
                        {items[0].x.title}
                        {items.length > 1 ? ' +' + (items.length - 1) : ''}
                      </span>
                      <span className="md:hidden month-count">{items.length} 项</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <div className="calendar-date flex items-center justify-between">
          <h2>
            {m} 月 {Number(day.slice(-2))} 日 <small className="opacity-60">{zone}</small>
          </h2>
          <button className="nota-action" onClick={() => setEdit(null)}>
            <Plus size={15} />
            新建日程
          </button>
        </div>
        {edit !== undefined && (
          <form
            key={edit?.id || 'create'}
            className="nota-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                title = String(f.get('title')).trim(),
                time = new Date(String(f.get('start'))),
                lead = Number(f.get('lead'));
              if (!title) return;
              const payload = { title, startAt: time.toISOString() };
              const ok = edit
                ? await run('updateEvent', edit.id, payload)
                : await run('createEvent', {
                    ...payload,
                    remindAt: lead >= 0 ? new Date(+time - lead * 60000).toISOString() : undefined,
                  });
              if (ok) select(local(payload.startAt));
            }}
          >
            <input required name="title" placeholder="日程名称" defaultValue={edit?.title} />
            <div className="time-label">
              设备时间 · {Intl.DateTimeFormat().resolvedOptions().timeZone}
              <DateTimeField
                name="start"
                defaultValue={
                  start
                    ? key(start) + 'T' + pad(start.getHours()) + ':' + pad(start.getMinutes())
                    : day + 'T09:00'
                }
              />
            </div>
            {edit ? (
              <small>改期会同步移动关联的未触发提醒。</small>
            ) : (
              <FieldChoice
                name="lead"
                label="提前提醒"
                options={['不提醒', '准时提醒', '提前 15 分钟', '提前 1 小时', '提前 1 天'].map(
                  (label, i) => ({ label, value: ['-1', '0', '15', '60', '1440'][i] }),
                )}
              />
            )}
            <div className="flex gap-4">
              <button className="nota-action">保存日程</button>
              <button type="button" onClick={() => setEdit(undefined)}>
                返回
              </button>
            </div>
          </form>
        )}
        {!selected.length && <p className="text-center py-8 opacity-60">当天没有日程、待办或提醒</p>}
        {selected.map(({ x, kind, time }) => (
          <div
            key={x.id}
            data-kind={kind}
            className="calendar-row flex flex-wrap items-center gap-3 rounded-xl p-4 bg-[var(--nota-surface)]"
          >
            <span className="tabular-nums">{formatTimeShort(time, zone)}</span>
            <small className="text-[var(--nota-accent)]">{kind}</small>
            <span className="calendar-title flex-1 min-w-24 break-all">
              {x.title}
              {'eventId' in x && x.eventId && <small className="block">关联日程</small>}
            </span>
            {'startAt' in x ? (
              <>
                <button onClick={() => setEdit(x)}>编辑</button>
                <button
                  onClick={async () => {
                    if (
                      (await ask('取消该日程及关联提醒？', '确认取消日程')) &&
                      (await run('updateEvent', x.id, { status: 'cancelled' }))
                    )
                      setEdit(undefined);
                  }}
                >
                  取消日程
                </button>
              </>
            ) : (
              <button onClick={() => go(kind === '待办' ? 'todos' : 'reminders')}>管理</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
