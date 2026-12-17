import { Tick, DateTimeField, useConfirm } from './UI';
import { Assistant } from './Actions';
import type { Run } from './CalendarView';
import { OperationUsage } from './Usage';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  HelpCircle,
  Loader2,
  RefreshCw,
  Square,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { NoteItem, ReminderItem, TodoItem } from '../types/nota';
import { formatDateFull, formatDateTimeReadable } from '../utils/date';
import { AudioPlayer } from './AudioPlayer';
import { NoteSourceMeta, NoteStatusLabel } from './StatusIndicator';

interface NoteDetailViewProps {
  data: import('../types/nota').WorkspaceResources;
  open: (id: string) => void;
  run: Run;
  note: NoteItem | null;
  timezone: string;
  todos: TodoItem[];
  reminders: ReminderItem[];
  onClose?: () => void;
  onToggleArchive: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onEditNote: (id: string, text: string) => void;
  onRetryNote: (noteId: string, editedTranscript?: string) => void;
  onStopNote: (noteId: string) => void;
  onReplyClarification: (noteId: string, reply: string) => void;
  onToggleTodo: (todoId: string) => void;
  onUpdateTodo: (todoId: string, patch: Partial<Pick<TodoItem, 'title' | 'dueAt'>>) => void;
  onCancelReminder: (reminderId: string) => void;
  onUpdateReminderTime: (reminderId: string, remindAt: string) => void;
  onAcceptSuggestion: (noteId: string, suggestionId: string) => void;
  onDismissSuggestion: (noteId: string, suggestionId: string) => void;
}

export function NoteDetailView({
  run,
  data,
  open,
  note,
  timezone,
  todos,
  reminders,
  onClose,
  onToggleArchive,
  onDeleteNote,
  onEditNote,
  onRetryNote,
  onStopNote,
  onReplyClarification,
  onToggleTodo,
  onUpdateTodo,
  onCancelReminder,
  onUpdateReminderTime,
  onAcceptSuggestion,
  onDismissSuggestion,
}: NoteDetailViewProps) {
  const ask = useConfirm();
  const [summary, setSummary] = useState<string | null>(null);
  const [clarifyInput, setClarifyInput] = useState('');
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [todoDraftTitle, setTodoDraftTitle] = useState('');
  const [editingRemId, setEditingRemId] = useState<string | null>(null);
  const [remDraftTime, setRemDraftTime] = useState('');

  useEffect(() => {
    setClarifyInput('');
    setEditingTranscript(false);
    setTranscriptDraft(note?.editedTranscript || note?.transcript || note?.rawText || '');
    setEditingTodoId(null);
    setEditingRemId(null);
  }, [note?.id, note?.editedTranscript, note?.transcript, note?.rawText]);

  if (!note) return null;

  const readable = (v: string) =>
    v.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, (x) =>
      formatDateTimeReadable(x, timezone),
    );
  const isRunning = ['queued', 'transcribing', 'processing'].includes(note.status);
  const linkedEvents = data.calendar.filter((x) => x.sourceNoteId === note.id);
  const changes = note.agentTrace.filter((s) => s.toolName === 'change_item');
  const linkedTodos = todos.filter((t) => t.sourceNoteId === note.id);
  const linkedReminders = reminders.filter((r) => r.sourceNoteId === note.id);
  const pendingSuggestions = note.suggestions.filter((s) => s.status === 'pending');

  const handleSaveTranscriptAndReprocess = () => {
    const trimmed = transcriptDraft.trim();
    if (!trimmed) return;
    setEditingTranscript(false);
    onRetryNote(note.id, trimmed);
  };

  return (
    <div className="h-full flex flex-col bg-[var(--nota-bg)]">
      {/* Detail Top Bar */}
      <div className="detail-tools min-h-12 px-3 md:px-5 py-1 flex-wrap border-b border-[var(--nota-border)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--nota-text-muted)] min-w-0">
          <span className="font-mono-tabular truncate">{formatDateFull(note.recordedAt, timezone)}</span>
          <span aria-hidden="true">·</span>
          <NoteSourceMeta source={note.source} />
          <span aria-hidden="true">·</span>
          <NoteStatusLabel status={note.status} />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={() => onStopNote(note.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--nota-danger)]/40 text-xs font-medium text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)] whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>停止</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onRetryNote(note.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{note.status === 'failed' || note.status === 'partial' ? '重试' : '重新整理'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleArchive(note.id)}
            className="p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
            title={note.archived ? '取消归档' : '归档'}
            aria-label={note.archived ? '取消归档' : '归档'}
          >
            {note.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={async () => {
              if (await ask('永久删除这条便签？')) onDeleteNote(note.id);
            }}
            className="p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)]"
            title="删除"
            aria-label="删除"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="hidden md:inline-flex p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] ml-1"
              title="关闭详情面板"
              aria-label="关闭详情面板"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Detail Content */}
      <div className="detail-content flex-1 overflow-y-auto px-5 md:px-6 py-5 pb-24 md:pb-10 space-y-6">
        <div>
          <h1 className="hidden md:block text-lg md:text-xl font-semibold tracking-tight text-[var(--nota-text)] leading-snug">
            {note.title}
          </h1>
          {note.tags.length > 0 && (
            <div className="detail-tags mt-2 flex flex-wrap gap-2 text-xs text-[var(--nota-text-muted)]">
              {note.tags.map((t) => (
                <span key={t}>#{t}</span>
              ))}
            </div>
          )}
        </div>

        {/* Live Status Banner */}
        {isRunning && (
          <div className="p-3.5 rounded-xl border border-[var(--nota-accent)]/30 bg-[var(--nota-accent-soft)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[var(--nota-text)]">
              <Loader2 className="w-4 h-4 text-[var(--nota-accent)] animate-spin shrink-0" />
              <span>
                {note.status === 'queued' && '任务已排队，正在分配处理资源...'}
                {note.status === 'transcribing' && '正在进行云端语音识别...'}
                {note.status === 'processing' && 'Agent 正在理解语义并调用工具...'}
              </span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[var(--nota-accent)] whitespace-nowrap">
              后台执行中
            </span>
          </div>
        )}

        {/* Error / Partial Banner */}
        {(note.status === 'failed' || note.status === 'partial') && note.errorMessage && (
          <div
            className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
              note.status === 'failed'
                ? 'border-[var(--nota-danger)]/30 bg-[var(--nota-danger-soft)]'
                : 'border-[var(--nota-warn)]/30 bg-[var(--nota-warn-soft)]'
            }`}
          >
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--nota-text)]">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  note.status === 'failed' ? 'text-[var(--nota-danger)]' : 'text-[var(--nota-warn)]'
                }`}
              />
              <span>{note.errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => onRetryNote(note.id)}
              className="px-3 py-1 rounded-lg bg-[var(--nota-surface)] border border-[var(--nota-border)] text-xs font-medium text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] shrink-0 whitespace-nowrap"
            >
              重试
            </button>
          </div>
        )}

        {/* Clarification Prompt */}
        {note.status === 'waiting_input' && note.clarification && !note.clarification.answeredReply && (
          <div className="p-4 rounded-xl border border-[var(--nota-warn)]/40 bg-[var(--nota-warn-soft)] space-y-3">
            <div className="flex items-start gap-2.5">
              <HelpCircle className="w-4 h-4 text-[var(--nota-warn)] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-[var(--nota-text)] mb-1">
                  需要补充确认后继续执行
                </div>
                <p className="text-xs text-[var(--nota-text-secondary)] leading-relaxed">
                  {note.clarification.question}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {note.clarification.quickOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onReplyClarification(note.id, opt)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs font-medium text-[var(--nota-text)] hover:border-[var(--nota-accent)] transition-colors whitespace-nowrap"
                >
                  {opt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!clarifyInput.trim()) return;
                onReplyClarification(note.id, clarifyInput.trim());
                setClarifyInput('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={clarifyInput}
                onChange={(e) => setClarifyInput(e.target.value)}
                placeholder="或输入具体时间 · 续接不额外扣次"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--nota-border)] bg-[var(--nota-surface)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)]"
              />
              <button
                type="submit"
                disabled={!clarifyInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-[var(--nota-cta)] enabled:hover:bg-[var(--nota-cta-hover)] text-[var(--nota-cta-fg)] text-xs font-medium disabled:opacity-40 whitespace-nowrap"
              >
                确认继续
              </button>
            </form>
          </div>
        )}

        {/* Audio Player */}

        {note.audio && (
          <div className="audio-section text-xs text-[var(--nota-text-muted)]">
            <AudioPlayer audio={note.audio} />
            <a href={note.audio.objectUrl + '?download=1'} download={note.audio.fileName}>
              下载原始音频
            </a>
            {note.asrPreview && <p className="mt-2">{note.asrPreview}</p>}
            {!!note.sentences?.length && (
              <details className="mt-2">
                <summary>转写时间轴</summary>
                {note.sentences
                  .filter((s) => s.text?.trim())
                  .map((s, i) => (
                    <p key={i} className="my-2">
                      {(s.begin_time / 1000).toFixed(1)} 秒 ·{' '}
                      {s.speaker_id != null && s.speaker_id >= 0
                        ? '说话人 ' + s.speaker_id
                        : '说话人未标定'}{' '}
                      {s.text}
                    </p>
                  ))}
              </details>
            )}
          </div>
        )}

        {/* AI Summary & Key Points */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2>摘要与重点</h2>
            {!isRunning && note.status !== 'waiting_input' && summary === null && (
              <button
                className="text-xs text-[var(--nota-accent)]"
                onClick={() => setSummary(note.summary || '')}
              >
                编辑摘要
              </button>
            )}
          </div>{' '}
          {summary !== null && (
            <form
              className="nota-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run('editSummary', note.id, summary)) setSummary(null);
              }}
            >
              <textarea required value={summary} onChange={(e) => setSummary(e.target.value)} />
              <div className="flex gap-3">
                <button className="nota-action">保存摘要</button>
                <button type="button" onClick={() => setSummary(null)}>
                  取消
                </button>
              </div>
            </form>
          )}
          {note.parentId && (
            <button className="text-xs" onClick={() => open(note.parentId!)}>
              回到上一条对话
            </button>
          )}
          {note.citations?.map((q, i) => (
            <button className="block text-xs text-left" key={i} onClick={() => open(q.noteId)}>
              引用 · {q.excerpt}
            </button>
          ))}
          {summary !== null ? null : isRunning && !note.summary ? (
            <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] space-y-2.5 animate-pulse">
              <div className="h-4 bg-[var(--nota-surface-sub)] rounded w-3/4" />
              <div className="h-3.5 bg-[var(--nota-surface-sub)] rounded w-full" />
            </div>
          ) : note.summary ? (
            <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] space-y-3">
              <p className="text-sm text-[var(--nota-text)] leading-relaxed">{note.summary}</p>
              {note.keyPoints.length > 0 && (
                <ul className="space-y-1.5 pt-2.5 border-t border-[var(--nota-border)]">
                  {note.keyPoints.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-baseline gap-2 text-xs text-[var(--nota-text-secondary)] leading-relaxed"
                    >
                      <span className="font-mono-tabular shrink-0 text-[var(--nota-text-muted)]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs text-[var(--nota-text-muted)]">
              暂无结构化摘要，点击右上角「重试」即可重新整理。
            </div>
          )}
        </section>

        {(linkedTodos.length + linkedReminders.length + linkedEvents.length + changes.length > 0 ||
          isRunning) && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--nota-text-muted)]">关联事项</h2>
              <span className="text-[11px] text-[var(--nota-text-muted)]">
                {linkedTodos.length + linkedReminders.length + linkedEvents.length + changes.length} 项
              </span>
            </div>

            {linkedTodos.length + linkedReminders.length + linkedEvents.length + changes.length === 0 ? (
              <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs text-[var(--nota-text-muted)]">
                {isRunning ? '正在整理，执行后会显示在这里。' : '此便签没有执行事项变更。'}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] divide-y divide-[var(--nota-border)]">
                {linkedEvents.map((x) => (
                  <a
                    className="block p-4 text-sm text-[var(--nota-accent)]"
                    href={
                      '/?page=calendar&date=' +
                      new Date(x.startAt).toLocaleDateString('sv-SE', { timeZone: data.user.timezone })
                    }
                    key={x.id}
                  >
                    日程 · {x.title} · {formatDateTimeReadable(x.startAt, timezone)}
                    {x.status === 'cancelled' ? ' · 已取消' : ''}
                  </a>
                ))}
                {changes.map((step) => (
                  <p key={step.id} className="p-4 text-sm">
                    {readable(step.resultSummary)}
                  </p>
                ))}
                {linkedTodos.map((todo) => (
                  <div key={todo.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <Tick
                        label={todo.status === 'completed' ? '取消完成' : '标记完成'}
                        checked={todo.status === 'completed'}
                        toggle={() => onToggleTodo(todo.id)}
                      />

                      <div className="min-w-0 flex-1">
                        {editingTodoId === todo.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={todoDraftTitle}
                              onChange={(e) => setTodoDraftTitle(e.target.value)}
                              className="flex-1 px-2 py-1 text-xs rounded border border-[var(--nota-accent)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (todoDraftTitle.trim()) {
                                  onUpdateTodo(todo.id, { title: todoDraftTitle.trim() });
                                }
                                setEditingTodoId(null);
                              }}
                              className="text-xs text-[var(--nota-accent)] font-medium whitespace-nowrap"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <div
                            className={`text-sm ${
                              todo.status === 'completed'
                                ? 'line-through text-[var(--nota-text-muted)]'
                                : 'text-[var(--nota-text)]'
                            }`}
                          >
                            {todo.title}
                          </div>
                        )}
                        <div className="detail-meta text-xs text-[var(--nota-text-muted)] mt-1 flex flex-wrap items-center gap-1.5">
                          <span>待办</span>
                          {todo.dueAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                截止 {formatDateTimeReadable(todo.dueAt, timezone)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {editingTodoId !== todo.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTodoId(todo.id);
                          setTodoDraftTitle(todo.title);
                        }}
                        className="p-1.5 rounded text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
                        aria-label="编辑待办"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {linkedReminders.map((rem) => (
                  <div key={rem.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <Clock
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          rem.status === 'cancelled'
                            ? 'text-[var(--nota-text-muted)]'
                            : 'text-[var(--nota-accent)]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm ${
                            rem.status === 'cancelled'
                              ? 'line-through text-[var(--nota-text-muted)]'
                              : 'text-[var(--nota-text)]'
                          }`}
                        >
                          {rem.title}
                        </div>
                        {editingRemId === rem.id ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <DateTimeField value={remDraftTime} onChange={setRemDraftTime} />
                            <button
                              type="button"
                              onClick={() => {
                                if (remDraftTime) {
                                  onUpdateReminderTime(rem.id, new Date(remDraftTime).toISOString());
                                }
                                setEditingRemId(null);
                              }}
                              className="text-xs font-medium text-[var(--nota-accent)] whitespace-nowrap"
                            >
                              更新
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRemId(null)}
                              className="text-xs text-[var(--nota-text-muted)] whitespace-nowrap"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div className="detail-meta text-xs text-[var(--nota-text-muted)] mt-1 flex flex-wrap items-center gap-1.5">
                            <span>提醒</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {formatDateTimeReadable(rem.remindAt, timezone)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {rem.status === 'upcoming'
                                ? '待触发'
                                : rem.status === 'triggered'
                                  ? '已触发'
                                  : '已取消'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {rem.status === 'upcoming' && editingRemId !== rem.id && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date(rem.remindAt);
                            const localStr = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                              .toISOString()
                              .slice(0, 16);
                            setRemDraftTime(localStr);
                            setEditingRemId(rem.id);
                          }}
                          className="p-1.5 rounded text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
                          aria-label="调整提醒时间"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelReminder(rem.id)}
                          className="p-1.5 rounded text-[var(--nota-text-muted)] hover:text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)]"
                          aria-label="取消提醒"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
        {/* AI Suggestions */}
        {pendingSuggestions.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--nota-text-muted)]">
                AI 建议事项（未自动执行）
              </h2>
              <span className="text-[11px] text-[var(--nota-text-muted)]">需确认后采纳</span>
            </div>
            <div className="space-y-2">
              {pendingSuggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="p-3.5 rounded-xl border border-dashed border-[var(--nota-border-strong)] bg-[var(--nota-surface-sub)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--nota-text)]">{sug.title}</div>
                    <p className="text-xs text-[var(--nota-text-secondary)] mt-0.5">{sug.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDismissSuggestion(note.id, sug.id)}
                      className="px-2.5 py-1 rounded-lg text-xs text-[var(--nota-text-muted)] hover:bg-[var(--nota-surface-hover)] whitespace-nowrap"
                    >
                      忽略
                    </button>
                    <button
                      type="button"
                      onClick={() => onAcceptSuggestion(note.id, sug.id)}
                      className="px-3 py-1 rounded-lg bg-[var(--nota-surface)] border border-[var(--nota-border)] text-xs font-medium text-[var(--nota-accent)] hover:border-[var(--nota-accent)] whitespace-nowrap"
                    >
                      采纳为待办
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Agent Trace Timeline */}
        <section className="space-y-2.5">
          {!isRunning && note.status !== 'waiting_input' && (
            <Assistant notes={data.notes} parent={note} open={open} run={run} />
          )}
        </section>

        {/* Raw Text / Transcript */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--nota-text-muted)]">
              {note.source === 'text' ? '原始记录文本' : '原始语音转写'}
            </h2>
            {!editingTranscript && !isRunning && (
              <button
                type="button"
                onClick={() => setEditingTranscript(true)}
                className="text-xs text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] inline-flex items-center gap-1"
              >
                <Edit3 className="w-3 h-3" />
                <span>修订</span>
              </button>
            )}
          </div>

          {editingTranscript ? (
            <div className="p-3.5 rounded-xl border border-[var(--nota-accent)] bg-[var(--nota-surface)] space-y-2.5">
              <textarea
                rows={4}
                value={transcriptDraft}
                onChange={(e) => setTranscriptDraft(e.target.value)}
                className="w-full resize-y text-sm text-[var(--nota-text)] bg-transparent focus:outline-none leading-relaxed"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTranscript(false);
                    setTranscriptDraft(note.editedTranscript || note.transcript || note.rawText);
                  }}
                  className="px-3 py-1 rounded-lg text-xs text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)]"
                >
                  取消
                </button>
                <button
                  disabled={!transcriptDraft.trim()}
                  type="button"
                  className="text-xs"
                  onClick={() => {
                    onEditNote(note.id, transcriptDraft);
                    setEditingTranscript(false);
                  }}
                >
                  仅保存
                </button>
                <button
                  type="button"
                  onClick={handleSaveTranscriptAndReprocess}
                  className="px-3 py-1 rounded-lg bg-[var(--nota-cta)] enabled:hover:bg-[var(--nota-cta-hover)] text-[var(--nota-cta-fg)] text-xs font-medium"
                >
                  保存并重新整理
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] text-sm text-[var(--nota-text-secondary)] leading-relaxed whitespace-pre-wrap">
              {note.editedTranscript || note.transcript || note.rawText || '暂无转写文本'}
            </div>
          )}
        </section>
        <section className="operation-info">
          <h2 className="font-semibold">处理详情</h2>{' '}
          <details className="trace-log" open={isRunning}>
            <summary>Agent 执行轨迹 · {note.agentTrace.length} 步</summary>
            {note.agentTrace.length === 0 ? (
              <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs text-[var(--nota-text-muted)]">
                尚无轨迹记录。
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] space-y-3.5">
                {note.agentTrace.map((step, index) => {
                  const isLast = index === note.agentTrace.length - 1;
                  return (
                    <div key={step.id} className="relative flex gap-3">
                      {!isLast && (
                        <div
                          className="absolute left-[9px] top-6 bottom-[-14px] w-px bg-[var(--nota-border)]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="mt-0.5 shrink-0">
                        {step.status === 'running' ? (
                          <Loader2 className="w-[18px] h-[18px] text-[var(--nota-accent)] animate-spin" />
                        ) : step.status === 'waiting' ? (
                          <HelpCircle className="w-[18px] h-[18px] text-[var(--nota-warn)]" />
                        ) : step.status === 'failed' ? (
                          <XCircle className="w-[18px] h-[18px] text-[var(--nota-danger)]" />
                        ) : (
                          <CheckCircle2 className="w-[18px] h-[18px] text-[var(--nota-success)]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-xs font-medium text-[var(--nota-text)]">
                              {step.label}
                            </span>
                            {step.toolName && (
                              <code className="text-[11px] font-mono-tabular text-[var(--nota-text-secondary)]">
                                {step.toolName}
                              </code>
                            )}
                          </div>
                          {typeof step.durationMs === 'number' && (
                            <span className="text-[11px] font-mono-tabular text-[var(--nota-text-muted)] shrink-0">
                              {step.durationMs}ms
                            </span>
                          )}
                        </div>
                        {step.paramsSummary && (
                          <details className="trace-params">
                            <summary>查看参数</summary>
                            <pre>{step.paramsSummary}</pre>
                          </details>
                        )}
                        {step.resultSummary && (
                          <div className="mt-1 text-xs text-[var(--nota-text-secondary)]">
                            {readable(step.resultSummary)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </details>
          {note.lastOperationId && <OperationUsage uid={note.userId} id={note.lastOperationId} />}
        </section>
      </div>
    </div>
  );
}
