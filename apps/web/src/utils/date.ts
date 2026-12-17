export function getShanghaiDateKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function getGreetingByHour(timezone: string = 'Asia/Shanghai'): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour >= 5 && hour < 12) return '早安';
  if (hour >= 12 && hour < 14) return '午安';
  if (hour >= 14 && hour < 18) return '下午好';
  return '晚上好';
}

export function formatHeaderDate(timezone: string = 'Asia/Shanghai'): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone,
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());
}

export function formatTimeShort(iso: string, timezone: string = 'Asia/Shanghai'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDateTimeReadable(iso: string, timezone: string = 'Asia/Shanghai'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDateFull(iso: string, timezone: string = 'Asia/Shanghai'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getDateGroupLabel(
  iso: string,
  timezone: string = 'Asia/Shanghai',
): '今天' | '昨天' | '更早' {
  const todayKey = getShanghaiDateKey(new Date());
  const yesterdayDate = new Date(Date.now() - 86400 * 1000);
  const yesterdayKey = getShanghaiDateKey(yesterdayDate);

  const targetKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));

  if (targetKey === todayKey) return '今天';
  if (targetKey === yesterdayKey) return '昨天';
  return '更早';
}

export function isDueToday(iso?: string): boolean {
  if (!iso) return false;
  const todayKey = getShanghaiDateKey(new Date());
  const targetKey = getShanghaiDateKey(new Date(iso));
  return targetKey === todayKey;
}

export function isUpcomingDue(iso?: string): boolean {
  if (!iso) return false;
  const todayKey = getShanghaiDateKey(new Date());
  const targetKey = getShanghaiDateKey(new Date(iso));
  return targetKey > todayKey;
}

export function buildTomorrowAtHour(hour: number, minute: number = 0): string {
  const d = new Date(Date.now() + 86400 * 1000);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function buildTodayAtHour(hour: number, minute: number = 0): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
