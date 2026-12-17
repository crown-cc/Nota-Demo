import { useMemo } from 'react';
import {
  CalendarDays,
  Bell,
  CheckSquare,
  Clock,
  Hash,
  Inbox,
  Moon,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { NavSection, NoteItem, QuotaState, ThemeMode, UserAccount } from '../types/nota';
import { getShanghaiDateKey } from '../utils/date';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  user: UserAccount;
  quota: QuotaState;
  notes: NoteItem[];
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  pendingTodoCount: number;
  upcomingReminderCount: number;
  unreadNotificationCount: number;
  onOpenNotifications: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSwitchAccountRequest: () => void;
}

export function SidebarContent({
  activeNav,
  onSelectNav,
  user,
  quota,
  notes,
  selectedTag,
  onSelectTag,
  pendingTodoCount,
  upcomingReminderCount,
  unreadNotificationCount,
  onOpenNotifications,
  theme,
  onToggleTheme,
  onSwitchAccountRequest,
  onToggleCollapse,
  showCollapseButton,
  onAfterNavigate,
}: Omit<SidebarProps, 'collapsed'> & {
  showCollapseButton?: boolean;
  onAfterNavigate?: () => void;
}) {
  const activeNotesCount = notes.filter((n) => !n.archived).length;
  const remainingQuota = Math.max(0, quota.limit - quota.used - quota.reserved);

  // Extract sorted unique tags from non-archived notes
  const tags = useMemo(() => {
    const map = new Map<string, number>();
    notes
      .filter((n) => !n.archived)
      .forEach((n) => {
        n.tags.forEach((t) => map.set(t, (map.get(t) || 0) + 1));
      });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  // Build 11x7 = 77 days activity heatmap ending today
  const heatmapCells = useMemo(() => {
    const countsByDay = new Map<string, number>();
    notes.forEach((n) => {
      const k = getShanghaiDateKey(new Date(n.recordedAt));
      countsByDay.set(k, (countsByDay.get(k) || 0) + 1);
    });

    const cells: { key: string; level: 0 | 1 | 2 | 3; count: number; isToday: boolean }[] = [];
    const todayKey = getShanghaiDateKey(new Date());
    const totalDays = 77;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400 * 1000);
      const k = getShanghaiDateKey(d);
      const count = countsByDay.get(k) || 0;
      const level: 0 | 1 | 2 | 3 = count >= 3 ? 3 : count === 2 ? 2 : count === 1 ? 1 : 0;
      cells.push({ key: k, level, count, isToday: k === todayKey });
    }
    return cells;
  }, [notes]);

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof Inbox;
    count?: number;
  }[] = [
    { id: 'inbox', label: '全部便签', icon: Inbox },
    { id: 'todos', label: '待办管理', icon: CheckSquare, count: pendingTodoCount },
    { id: 'reminders', label: '提醒中心', icon: Clock, count: upcomingReminderCount },
    { id: 'calendar', label: '日历', icon: CalendarDays },
    { id: 'query', label: '历史问答', icon: Search },
    { id: 'settings', label: '设置与账户', icon: Settings },
  ];

  return (
    <div className="sidebar-body flex flex-col h-full select-none">
      {/* Top User Row (flomo-inspired calm header) */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onSwitchAccountRequest();
            onAfterNavigate?.();
          }}
          className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition-opacity"
        >
          <span className="profile-initial">{Array.from(user.name)[0]}</span>
          <span className="text-sm font-semibold text-[var(--nota-menu)] truncate">{user.name}</span>
          <span className="px-1.5 py-0.5 rounded bg-[var(--nota-surface-hover)] text-[11px] font-mono-tabular font-medium text-[var(--nota-text-muted)] uppercase shrink-0">
            {user.plan}
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors"
            title="通知中心"
            aria-label="通知中心"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--nota-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors"
            title={theme === 'light' ? '切换深色模式' : '切换浅色模式'}
            aria-label="切换主题"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {showCollapseButton && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors"
              title={onAfterNavigate ? '关闭抽屉' : '折叠侧栏'}
              aria-label={onAfterNavigate ? '关闭抽屉' : '折叠侧栏'}
            >
              {onAfterNavigate ? <X size={16} /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Metrics (Notes / Todos / Today Quota) */}
      <div className="px-4 py-2 flex justify-between">
        <div>
          <div className="text-2xl font-semibold tabular-nums text-[var(--nota-caption)] leading-tight">
            {activeNotesCount}
          </div>
          <div className="text-[11px] text-[var(--nota-caption)] mt-0.5">便签</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-[var(--nota-caption)] leading-tight">
            {pendingTodoCount}
          </div>
          <div className="text-[11px] text-[var(--nota-caption)] mt-0.5">待办</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-[var(--nota-caption)] leading-tight">
            {quota.isUnlimited ? '∞' : remainingQuota}
          </div>
          <div className="text-[11px] text-[var(--nota-caption)] mt-0.5">
            {quota.isUnlimited ? 'Pro额度' : '今日剩余'}
          </div>
        </div>
      </div>

      {/* Subtle Activity Matrix (11 cols x 7 rows) */}
      <div className="px-4 pt-3 pb-5">
        <div
          className="grid grid-flow-col grid-rows-7 gap-2 justify-between"
          aria-label="近期记录活跃分布"
        >
          {heatmapCells.map((cell) => {
            const bg =
              cell.level === 3
                ? 'var(--nota-heat-3)'
                : cell.level === 2
                  ? 'var(--nota-heat-2)'
                  : cell.level === 1
                    ? 'var(--nota-heat-1)'
                    : 'var(--nota-heat-0)';
            return (
              <div
                key={cell.key}
                title={`${cell.key} · ${cell.count} 条记录`}
                className={`w-full max-w-4 aspect-square rounded-[3px] ${
                  cell.isToday ? 'ring-1 ring-[var(--nota-accent)]' : ''
                }`}
                style={{ backgroundColor: bg }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] text-[var(--nota-caption)] mt-1.5">
          {[...new Set(heatmapCells.map((cell) => Number(cell.key.slice(5, 7))))].map((month) => (
            <span key={month}>{month} 月</span>
          ))}
        </div>
      </div>

      {/* Scrollable Navigation + Tags */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-7">
        <nav className="space-y-0.5" aria-label="主导航">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id && !(item.id === 'inbox' && selectedTag !== null);
            return (
              <button
                key={item.id}
                aria-current={active ? 'page' : undefined}
                type="button"
                onClick={() => {
                  if (item.id === 'inbox') onSelectTag(null);
                  onSelectNav(item.id);
                  onAfterNavigate?.();
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[14px] font-normal transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--nota-active-nav)] text-[var(--nota-text)]'
                    : 'text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[var(--nota-text)]' : 'text-[var(--nota-text-muted)]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="text-xs font-mono-tabular text-[var(--nota-caption)]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* All Tags (flomo signature) */}
        {tags.length > 0 && (
          <div>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-[var(--nota-caption)]">
              全部标签
            </div>
            <div className="space-y-0.5">
              {tags.map(([tag, count]) => {
                const isSelected = activeNav === 'inbox' && selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectNav('inbox');
                      onSelectTag(isSelected ? null : tag);
                      onAfterNavigate?.();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[14px] transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[var(--nota-active-nav)] text-[var(--nota-menu)] font-medium'
                        : 'text-[var(--nota-menu)] hover:text-[var(--nota-menu)] hover:bg-[var(--nota-surface-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Hash className="w-3.5 h-3.5 text-[var(--nota-menu)] shrink-0" />
                      <span className="truncate">{tag}</span>
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[var(--nota-caption)]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  if (props.collapsed) {
    const navIcons: { id: NavSection; label: string; icon: typeof Inbox }[] = [
      { id: 'inbox', label: '全部便签', icon: Inbox },
      { id: 'todos', label: '待办管理', icon: CheckSquare },
      { id: 'reminders', label: '提醒中心', icon: Clock },
      { id: 'calendar', label: '日历', icon: CalendarDays },
      { id: 'query', label: '历史问答', icon: Search },
      { id: 'settings', label: '设置与账户', icon: Settings },
    ];
    return (
      <aside className="hidden md:flex flex-col items-center justify-between w-14 shrink-0 h-screen sticky top-0 bg-[var(--nota-bg)] py-3">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={props.onToggleCollapse}
            className="p-2 rounded-lg text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
            title="展开侧栏"
            aria-label="展开侧栏"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>

          <div className="w-6 h-px bg-[var(--nota-border)] my-1" />

          {navIcons.map((item) => {
            const Icon = item.icon;
            const active = props.activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onSelectNav(item.id)}
                title={item.label}
                className={`p-2 rounded-lg transition-colors ${
                  active
                    ? 'bg-[var(--nota-active-nav)] text-[var(--nota-text)]'
                    : 'text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={props.onOpenNotifications}
            title="通知中心"
            className="relative p-2 rounded-lg text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
          >
            <Bell className="w-4 h-4" />
            {props.unreadNotificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--nota-accent)]" />
            )}
          </button>
          <button
            type="button"
            onClick={props.onToggleTheme}
            title="切换主题"
            className="p-2 rounded-lg text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
          >
            {props.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="hidden md:block w-[296px] shrink-0 h-screen sticky top-0 bg-[var(--nota-bg)]">
      <SidebarContent {...props} showCollapseButton />
    </aside>
  );
}
