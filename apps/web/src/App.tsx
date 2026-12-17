import { CalendarView } from './components/CalendarView';
import { Assistant } from './components/Actions';
import { useCapture } from './services/drafts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { InboxView } from './components/InboxView';
import { MobileDrawer, MobileHeader } from './components/MobileNav';
import { NoteDetailView } from './components/NoteDetailView';
import { NotificationDrawer } from './components/NotificationDrawer';
import { QueryView } from './components/QueryView';
import { RemindersView } from './components/RemindersView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TodosView } from './components/TodosView';
import { request, useResources } from './services/api';
import { useSearchParams } from 'react-router-dom';
import { AudioAsset, NavSection, ThemeMode, WorkspaceResources } from './types/nota';

interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

const THEME_STORAGE_KEY = 'nota_theme_mode_v1';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  const [params, setParams] = useSearchParams();
  const activeNav = (params.get('page') || 'inbox') as NavSection;
  function setActiveNav(page: NavSection) {
    setParams({ page });
  }
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  // Desktop detail drawer stays closed by default for flomo-style centered calm feed, opens when a note is clicked or created
  const chat = useRef<HTMLDivElement>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const detailPanel = useRef<HTMLDivElement>(null);
  const selectedNoteId = params.get('note');
  function setSelectedNoteId(note: string | null) {
    if (note) setParams({ page: 'inbox', note });
    else if (selectedNoteId) setParams({ page: activeNav });
  }
  function closeDetail() {
    const panel = detailPanel.current;
    if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSelectedNoteId(null);
      return;
    }
    const path = location.href;
    const exit = panel.animate(
      [
        { opacity: 1, translate: '0' },
        { opacity: 0, translate: '24px' },
      ],
      { duration: 160, easing: 'ease-in', fill: 'forwards' },
    );
    exit.onfinish = () => {
      if (detailPanel.current === panel && location.href === path) setSelectedNoteId(null);
      else exit.cancel();
    };
  }
  const [showMobileRecorder, setShowMobileRecorder] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const { workspace, run, loading, failed } = useResources((msg) => pushToast(msg, 'error'));
  const capture = useCapture(workspace?.user?.id, (id) => setParams({ page: 'inbox', note: id }));
  if (failed && !workspace?.notes)
    return <button onClick={() => location.reload()}>连接失败，重新加载</button>;
  if (loading) return <div className="p-8">正在加载…</div>;
  const accounts = [];
  const handleSignIn = () => location.reload();
  const handleSignOut = async () => {
    await request('logout', {});
    location.href = '/';
  };
  const handleJumpToNote = (id: string) => setSelectedNoteId(id);
  const handleRetryNote = (id: string, value?: string) => run('retry', id, value);
  const handleStopNote = (id: string) => run('stop', id);
  const handleReplyClarification = (id: string, value: string) => run('reply', id, value);
  const handleAskQuestion = (q: string) => run('ask', q);

  if (!workspace) {
    return (
      <AuthView
        accounts={accounts}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSelectAccount={handleSignIn}
      />
    );
  }

  const activeNote = workspace.notes.find((n) => n.id === selectedNoteId) || null;
  const pendingTodoCount = workspace.todos.filter((t) => t.status === 'pending').length;
  const upcomingReminderCount = workspace.reminders.filter((r) => r.status === 'upcoming').length;
  const unreadNotificationCount = workspace.notifications.filter((n) => !n.readAt).length;

  const mobilePageTitle =
    activeNav === 'calendar'
      ? '日历'
      : activeNav === 'assistant'
        ? 'AI 助手'
        : activeNav === 'inbox'
          ? activeNote
            ? activeNote.title
            : selectedTag
              ? `#${selectedTag}`
              : '全部便签'
          : activeNav === 'todos'
            ? '待办管理'
            : activeNav === 'reminders'
              ? '提醒中心'
              : activeNav === 'query'
                ? '历史问答'
                : '设置与账户';

  return (
    <div
      className={`nota-shell ${activeNote ? 'with-detail' : ''} flex flex-col md:flex-row bg-[var(--nota-bg)] text-[var(--nota-text)]`}
    >
      {/* Desktop Flomo-Style Left Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
        }}
        user={workspace.user}
        quota={workspace.quota}
        notes={workspace.notes}
        selectedTag={selectedTag}
        onSelectTag={(tag) => {
          setSelectedTag(tag);
          setSelectedNoteId(null);
        }}
        pendingTodoCount={pendingTodoCount}
        upcomingReminderCount={upcomingReminderCount}
        unreadNotificationCount={unreadNotificationCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSwitchAccountRequest={() => {
          setActiveNav('settings');
        }}
      />

      {/* Mobile Compact Header */}
      {(activeNav !== 'inbox' || activeNote) && (
        <MobileHeader
          title={mobilePageTitle}
          showBack={activeNav === 'inbox' && Boolean(activeNote)}
          onBack={closeDetail}
          onOpenDrawer={() => setMobileDrawerOpen(true)}
          unreadCount={unreadNotificationCount}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {/* Mobile Flomo-Style Slide-Out Drawer */}
      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
        }}
        user={workspace.user}
        quota={workspace.quota}
        notes={workspace.notes}
        selectedTag={selectedTag}
        onSelectTag={(tag) => {
          setSelectedTag(tag);
          setSelectedNoteId(null);
        }}
        pendingTodoCount={pendingTodoCount}
        upcomingReminderCount={upcomingReminderCount}
        unreadNotificationCount={unreadNotificationCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSwitchAccountRequest={() => {
          setActiveNav('settings');
        }}
      />

      {/* Main Content Area */}
      <main
        key={activeNav}
        data-page={activeNav}
        className="flex-1 flex min-w-0 min-h-0 md:h-screen overflow-hidden relative"
      >
        {activeNav === 'inbox' && (
          <div className="flex-1 flex min-w-0 min-h-0">
            {/* Centered Spacious Feed */}
            <div className={`flex-1 min-w-0 h-full min-h-0 ${activeNote ? 'hidden md:block' : 'block'}`}>
              <InboxView
                onSearchAI={(question) => {
                  setActiveNav('query');
                  void handleAskQuestion(question);
                }}
                onMenu={() => setMobileDrawerOpen(true)}
                unread={unreadNotificationCount}
                calendar={workspace.calendar}
                run={run}
                user={workspace.user}
                quota={workspace.quota}
                notes={workspace.notes}
                todos={workspace.todos}
                reminders={workspace.reminders}
                selectedNoteId={selectedNoteId}
                selectedTag={selectedTag}
                onClearTag={() => setSelectedTag(null)}
                onSelectTag={(tag) => setSelectedTag(tag)}
                onSelectNote={(id) =>
                  setSelectedNoteId(selectedNoteId === id && window.innerWidth >= 768 ? null : id)
                }
                onSubmitTextNote={capture.text}
                onSubmitAudioNote={capture.audio}
                onToggleArchive={(noteId) => run('toggleArchiveNote', noteId)}
                showMobileRecorder={showMobileRecorder}
                onSetShowMobileRecorder={setShowMobileRecorder}
              />
            </div>

            {/* Docked (xl) / Slide-Over (md-lg) / Fullscreen (mobile) Detail Panel */}
            {activeNote && (
              <>
                <div
                  className="detail-mask hidden md:block xl:hidden absolute inset-0 z-20"
                  onClick={closeDetail}
                />
                <div
                  ref={detailPanel}
                  className="detail-panel w-full md:w-[min(500px,calc(100vw-296px))] xl:w-[490px] md:fixed xl:static md:right-0 md:top-0 md:bottom-0 z-30 shrink-0 border-l border-[var(--nota-border)] h-full min-h-0 animate-slide-in-right"
                >
                  <NoteDetailView
                    key={activeNote.id}
                    run={run}
                    data={workspace}
                    open={handleJumpToNote}
                    onEditNote={(id, value) => run('editNote', id, value)}
                    note={activeNote}
                    timezone={workspace.user.timezone}
                    todos={workspace.todos}
                    reminders={workspace.reminders}
                    onClose={closeDetail}
                    onToggleArchive={(noteId) => run('toggleArchiveNote', noteId)}
                    onDeleteNote={async (noteId) => {
                      if (!(await run('deleteNote', noteId))) return;
                      setSelectedNoteId(null);
                      pushToast('已删除便签', 'info');
                    }}
                    onRetryNote={handleRetryNote}
                    onStopNote={handleStopNote}
                    onReplyClarification={handleReplyClarification}
                    onToggleTodo={(todoId) => run('toggleTodo', todoId)}
                    onUpdateTodo={(todoId, patch) => run('updateTodo', todoId, patch)}
                    onCancelReminder={(remId) =>
                      run('updateReminder', remId, {
                        status: 'cancelled',
                      })
                    }
                    onUpdateReminderTime={(remId, remindAt) =>
                      run('updateReminder', remId, { remindAt })
                    }
                    onAcceptSuggestion={async (noteId, sugId) => {
                      if (await run('acceptSuggestion', noteId, sugId))
                        pushToast('已采纳建议并加入待办列表', 'success');
                    }}
                    onDismissSuggestion={(noteId, sugId) => run('dismissSuggestion', noteId, sugId)}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {activeNav === 'calendar' && (
          <CalendarView run={run} data={workspace} go={(page) => setParams({ page })} />
        )}
        {activeNav === 'assistant' && (
          <div className="flex-1 overflow-auto">
            <div className="max-w-2xl mx-auto p-4 space-y-4">
              <Assistant run={run} notes={workspace.notes} open={handleJumpToNote} />
            </div>
          </div>
        )}
        {activeNav === 'todos' && (
          <TodosView
            run={run}
            todos={workspace.todos}
            timezone={workspace.user.timezone}
            onCreateTodo={(title, dueAt) => run('createManualTodo', title, dueAt)}
            onToggleTodo={(todoId) => run('toggleTodo', todoId)}
            onUpdateTodo={(todoId, patch) => run('updateTodo', todoId, patch)}
            onDeleteTodo={(todoId) => run('deleteTodo', todoId)}
            onJumpToNote={handleJumpToNote}
          />
        )}

        {activeNav === 'reminders' && (
          <RemindersView
            onCreate={(title, time, repeat) => run('createReminder', title, time, repeat)}
            reminders={workspace.reminders}
            notifications={workspace.notifications}
            timezone={workspace.user.timezone}
            onUpdateReminder={(remId, patch) => run('updateReminder', remId, patch)}
            onJumpToNote={handleJumpToNote}
            onMarkNotificationRead={(notifId) => run('markNotificationRead', notifId)}
          />
        )}

        {activeNav === 'query' && (
          <QueryView
            queryHistory={workspace.queryHistory}
            quota={workspace.quota}
            timezone={workspace.user.timezone}
            onAskQuestion={handleAskQuestion}
            onJumpToNote={handleJumpToNote}
          />
        )}

        {activeNav === 'settings' && (
          <SettingsView
            run={run}
            user={workspace.user}
            accounts={accounts}
            quota={workspace.quota}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onUpdateUser={(patch) => run('updateUserSettings', patch)}
            onSwitchAccount={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}
      </main>
      {activeNav !== 'assistant' && !activeNote && !showMobileRecorder && (
        <>
          <button className="chat-launch" aria-label="打开 AI 对话" popoverTarget="nota-chat">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M3 10v4m4-8v12m5-15v18m5-13v8m4-6v4" />
              </g>
            </svg>
          </button>
          <div
            ref={chat}
            popover="auto"
            id="nota-chat"
            role="dialog"
            aria-label="AI 助手"
            className="chat-panel"
          >
            <header>
              AI 助手
              <button aria-label="收起对话面板" popoverTarget="nota-chat" popoverTargetAction="hide">
                <X size={18} />
              </button>
            </header>
            <Assistant
              run={run}
              notes={workspace.notes}
              open={(id) => {
                chat.current?.hidePopover();
                handleJumpToNote(id);
              }}
            />
          </div>
        </>
      )}

      {/* Unified Notification Drawer */}
      <NotificationDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={workspace.notifications}
        timezone={workspace.user.timezone}
        onMarkRead={(id) => run('markNotificationRead', id)}
        onMarkAllRead={() => run('markAllNotificationsRead')}
        onJumpToNote={handleJumpToNote}
      />

      {capture.failed.length > 0 && (
        <div className="fixed bottom-5 right-4 z-50 p-4 bg-[var(--nota-surface)] shadow rounded-xl">
          {capture.failed.map((d) => (
            <div key={d.key} className="flex gap-3">
              <span>
                {d.preview ? '恢复录音' : capture.message || '未提交'} · {d.rawText.slice(0, 12)}
              </span>
              <button onClick={() => capture.retry(d)}>提交</button>
              <button onClick={() => capture.remove(d)}>丢弃</button>
            </div>
          ))}
        </div>
      )}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[var(--nota-border-strong)] bg-[var(--nota-surface)] shadow-md text-xs text-[var(--nota-text)] animate-nota-in"
            >
              {t.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--nota-success)] shrink-0" />
              ) : t.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[var(--nota-danger)] shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-[var(--nota-accent)] shrink-0" />
              )}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-[var(--nota-text-muted)] hover:text-[var(--nota-text)]"
                aria-label="关闭提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
