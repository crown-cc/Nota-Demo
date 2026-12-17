import {
  Bell,
  CheckSquare,
  ChevronLeft,
  Clock,
  Inbox,
  Menu,
  AudioLines,
  MessagesSquare,
  X,
} from 'lucide-react';
import { NavSection, NoteItem, QuotaState, ThemeMode, UserAccount } from '../types/nota';
import { SidebarContent } from './Sidebar';

interface MobileHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  onOpenDrawer: () => void;
  unreadCount: number;
  onOpenNotifications: () => void;
}

export function MobileHeader({
  title,
  showBack,
  onBack,
  onOpenDrawer,
  unreadCount,
  onOpenNotifications,
}: MobileHeaderProps) {
  return (
    <header className="md:hidden grid grid-cols-[44px_minmax(0,1fr)_44px] items-center h-14 px-2 text-[var(--nota-text-secondary)]">
      <button
        type="button"
        onClick={showBack ? onBack : onOpenDrawer}
        aria-label={showBack ? '返回' : '打开菜单'}
        className="size-11 grid place-items-center rounded-full active:bg-[var(--nota-surface-hover)]"
      >
        {showBack ? <ChevronLeft size={23} /> : <Menu size={21} strokeWidth={1.7} />}
      </button>
      <h1 className="truncate text-center text-base font-medium text-[var(--nota-text)]">{title}</h1>
      <button
        type="button"
        onClick={onOpenNotifications}
        className="relative size-11 grid place-items-center rounded-full active:bg-[var(--nota-surface-hover)]"
        aria-label="通知中心"
      >
        <Bell size={20} strokeWidth={1.65} />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 size-2 rounded-full bg-[var(--nota-accent)] ring-2 ring-[var(--nota-bg)]">
            <span className="sr-only">{unreadCount} 条未读</span>
          </span>
        )}
      </button>
    </header>
  );
}

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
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

export function MobileDrawer({ open, onClose, ...sidebarProps }: MobileDrawerProps) {
  if (!open) return null;

  return (
    <div className="md:hidden fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-[78%] max-w-[300px] h-full bg-[var(--nota-surface-sub)] border-r border-[var(--nota-border)] animate-slide-in-left">
        <button type="button" onClick={onClose} className="sr-only" aria-label="关闭抽屉">
          <X />
        </button>
        <SidebarContent {...sidebarProps} onToggleCollapse={onClose} onAfterNavigate={onClose} />
      </div>
    </div>
  );
}

interface MobileBottomNavProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  onQuickRecord: () => void;
}

export function MobileBottomNav({ activeNav, onSelectNav, onQuickRecord }: MobileBottomNavProps) {
  const tabs = [
    ['inbox', '便签', Inbox],
    ['todos', '待办', CheckSquare],
    ['record', '录音', AudioLines],
    ['reminders', '提醒', Clock],
    ['query', '问答', MessagesSquare],
  ] as const;
  return (
    <nav
      aria-label="移动端底部导航"
      className="md:hidden shrink-0 grid grid-cols-5 items-center px-2 pt-1.5 pb-safe bg-[var(--nota-surface)] shadow-[0_-1px_var(--nota-border)]"
    >
      {tabs.map(([id, label, Icon]) =>
        id === 'record' ? (
          <button
            key={id}
            type="button"
            aria-label="开始语音记录"
            onClick={onQuickRecord}
            className="grid place-items-center size-12 justify-self-center rounded-full bg-[var(--nota-accent-soft)] text-[var(--nota-accent)] active:scale-95 transition-transform"
          >
            <Icon size={24} strokeWidth={2} />
          </button>
        ) : (
          <button
            key={id}
            type="button"
            aria-current={activeNav === id ? 'page' : undefined}
            onClick={() => onSelectNav(id)}
            className="flex flex-col items-center justify-center gap-1 h-12 text-[11px] leading-none text-[var(--nota-text-muted)] aria-[current=page]:text-[var(--nota-accent)] aria-[current=page]:font-medium"
          >
            <Icon size={21} strokeWidth={activeNav === id ? 2 : 1.6} />
            {label}
          </button>
        ),
      )}
    </nav>
  );
}
