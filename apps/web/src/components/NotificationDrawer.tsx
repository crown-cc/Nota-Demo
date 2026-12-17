import { Bell, CheckCheck, ExternalLink, Sparkles, X } from 'lucide-react';
import { NotificationItem } from '../types/nota';
import { formatDateTimeReadable } from '../utils/date';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  timezone: string;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onJumpToNote: (noteId: string) => void;
}

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  timezone,
  onMarkRead,
  onMarkAllRead,
  onJumpToNote,
}: NotificationDrawerProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="通知中心"
        className="relative z-10 w-full max-w-md h-full bg-[var(--nota-surface)] border-l border-[var(--nota-border)] flex flex-col animate-nota-in"
      >
        <div className="h-14 px-5 border-b border-[var(--nota-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--nota-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--nota-text)]">通知中心</h2>
            {unreadCount > 0 && (
              <span className="text-xs font-mono-tabular text-[var(--nota-accent)]">
                · {unreadCount} 条未读
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>全部已读</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)]"
              aria-label="关闭通知中心"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-2.5 border-b border-[var(--nota-border)] bg-[var(--nota-surface-sub)] flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--nota-text-muted)]">站内提醒到期后将在此自动推送</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--nota-border)]">
          {notifications.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Bell className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-3 opacity-60" />
              <div className="text-sm font-medium text-[var(--nota-text)] mb-1">暂无通知</div>
              <p className="text-xs text-[var(--nota-text-muted)]">
                当便签设置的提醒到期后，系统会在这里汇总展示通知与来源跳转。
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const unread = !item.readAt;
              return (
                <div
                  key={item.id}
                  className={`px-5 py-4 transition-colors ${
                    unread ? 'bg-[var(--nota-accent-soft)]/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <div className="text-sm font-medium text-[var(--nota-text)] leading-snug">
                      {item.title}
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[var(--nota-text-muted)] whitespace-nowrap shrink-0">
                      {formatDateTimeReadable(item.createdAt, timezone)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--nota-text-secondary)] leading-relaxed mb-2.5">
                    {item.body}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      {item.noteId && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkRead(item.id);
                            onJumpToNote(item.noteId!);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[var(--nota-accent)] hover:underline whitespace-nowrap"
                        >
                          <span>查看来源便签</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {unread ? (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] whitespace-nowrap"
                      >
                        标为已读
                      </button>
                    ) : (
                      <span className="text-[var(--nota-text-muted)]">已读</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
