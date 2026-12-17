import { Drawer } from './UI';
import { Bell, ChevronLeft, Menu } from 'lucide-react';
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
    <header className="mobile-top md:hidden">
      <button
        type="button"
        onClick={showBack ? onBack : onOpenDrawer}
        aria-label={showBack ? '返回' : '打开菜单'}
        className="size-11 grid place-items-center rounded-full active:bg-[var(--nota-surface-hover)]"
      >
        {showBack ? <ChevronLeft size={23} /> : <Menu size={21} strokeWidth={1.7} />}
      </button>
      <h1 className="truncate text-left text-lg font-semibold text-[var(--nota-text)]">{title}</h1>
      <button
        type="button"
        onClick={onOpenNotifications}
        className="relative size-11 grid place-items-center rounded-full active:bg-[var(--nota-surface-hover)]"
        aria-label="通知中心"
      >
        <Bell size={20} strokeWidth={1.65} />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 size-2 rounded-full bg-[var(--nota-accent)] ring-2 ring-[var(--nota-bg)]">
            <span className="sr-only focus:not-sr-only">{unreadCount} 条未读</span>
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
  return (
    <Drawer open={open} side="left" title="主菜单" onClose={onClose}>
      <div className="relative z-10 mobile-drawer w-[85%] max-w-[322px] h-full bg-[var(--nota-surface-sub)] border-r border-[var(--nota-border)] animate-slide-in-left">
        <SidebarContent
          showCollapseButton
          {...sidebarProps}
          onOpenNotifications={() => {
            onClose();
            sidebarProps.onOpenNotifications();
          }}
          onToggleCollapse={onClose}
          onAfterNavigate={onClose}
        />
      </div>
    </Drawer>
  );
}
