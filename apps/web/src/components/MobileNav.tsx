import { Bell, CheckSquare, ChevronLeft, Clock, Inbox, Menu, Mic, Search, X } from 'lucide-react';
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
    <header className="md:hidden sticky top-0 z-30 h-12 px-3 bg-[var(--nota-bg)]/95 backdrop-blur-md border-b border-[var(--nota-border)] flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        {showBack && onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
            aria-label="返回"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenDrawer}
            className="relative min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
            aria-label="打开菜单"
          >
            <Menu className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2 w-1.5 h-1.5 rounded-full bg-[var(--nota-accent)]" />
            )}
          </button>
        )}
        <h1 className="text-[15px] font-semibold text-[var(--nota-text)] truncate">{title}</h1>
      </div>

      <button
        type="button"
        onClick={onOpenNotifications}
        className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)]"
        aria-label="通知中心"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--nota-accent)] text-[var(--nota-accent-fg)] text-[9px] font-mono-tabular font-semibold flex items-center justify-center">
            {unreadCount}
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
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--nota-surface)]/95 backdrop-blur-md border-t border-[var(--nota-border)] pb-safe"
      aria-label="移动端底部导航"
    >
      <div className="grid grid-cols-5 items-center h-13 px-1">
        <button
          type="button"
          onClick={() => onSelectNav('inbox')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeNav === 'inbox' ? 'text-[var(--nota-text)]' : 'text-[var(--nota-text-muted)]'
          }`}
        >
          <Inbox className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">便签</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectNav('todos')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeNav === 'todos' ? 'text-[var(--nota-text)]' : 'text-[var(--nota-text-muted)]'
          }`}
        >
          <CheckSquare className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">待办</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onQuickRecord}
            className="w-10 h-10 rounded-full bg-[var(--nota-cta)] text-[var(--nota-cta-fg)] flex items-center justify-center shadow-sm active:scale-95 transition-transform"
            aria-label="开始语音记录"
          >
            <Mic className="w-[18px] h-[18px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectNav('reminders')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeNav === 'reminders' ? 'text-[var(--nota-text)]' : 'text-[var(--nota-text-muted)]'
          }`}
        >
          <Clock className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">提醒</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectNav('query')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeNav === 'query' ? 'text-[var(--nota-text)]' : 'text-[var(--nota-text-muted)]'
          }`}
        >
          <Search className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">问答</span>
        </button>
      </div>
    </nav>
  );
}
