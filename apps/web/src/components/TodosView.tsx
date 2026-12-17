import { useBatch } from './Actions';
import type { Run } from './CalendarView';
import { Choice } from './Choice';
import React, { useMemo, useState } from 'react';
import { Bot, Calendar, Check, CheckSquare, Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { TodoItem } from '../types/nota';
import {
  buildTodayAtHour,
  buildTomorrowAtHour,
  formatDateTimeReadable,
  isDueToday,
  isUpcomingDue,
} from '../utils/date';

type TodoTab = 'today' | 'upcoming' | 'all' | 'completed';

interface TodosViewProps {
  run: Run;
  todos: TodoItem[];
  timezone: string;
  onCreateTodo: (title: string, dueAt?: string) => void;
  onToggleTodo: (todoId: string) => void;
  onUpdateTodo: (todoId: string, patch: Partial<Pick<TodoItem, 'title' | 'dueAt'>>) => void;
  onDeleteTodo: (todoId: string) => void;
  onJumpToNote: (noteId: string) => void;
}

export function TodosView({
  run,
  todos,
  timezone,
  onCreateTodo,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onJumpToNote,
}: TodosViewProps) {
  const [activeTab, setActiveTab] = useState<TodoTab>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newDuePreset, setNewDuePreset] = useState<'today' | 'tomorrow' | 'none'>('today');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');

  const filteredTodos = useMemo(() => {
    return todos.filter((t) => {
      if (activeTab === 'completed') return t.status === 'completed';
      if (t.status === 'completed') return false;
      if (activeTab === 'today') return isDueToday(t.dueAt);
      if (activeTab === 'upcoming') return isUpcomingDue(t.dueAt);
      return true;
    });
  }, [todos, activeTab]);

  const counts = useMemo(() => {
    const pending = todos.filter((t) => t.status === 'pending');
    return {
      today: pending.filter((t) => isDueToday(t.dueAt)).length,
      upcoming: pending.filter((t) => isUpcomingDue(t.dueAt)).length,
      all: pending.length,
      completed: todos.filter((t) => t.status === 'completed').length,
    };
  }, [todos]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const dueAt =
      newDuePreset === 'today'
        ? buildTodayAtHour(18, 0)
        : newDuePreset === 'tomorrow'
          ? buildTomorrowAtHour(18, 0)
          : undefined;
    onCreateTodo(trimmed, dueAt);
    setNewTitle('');
  };

  const startEdit = (todo: TodoItem) => {
    setEditingId(todo.id);
    setEditTitle(todo.title);
    if (todo.dueAt) {
      const d = new Date(todo.dueAt);
      setEditDate(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    } else {
      setEditDate('');
    }
  };

  const saveEdit = (todoId: string) => {
    if (editTitle.trim()) {
      onUpdateTodo(todoId, {
        title: editTitle.trim(),
        dueAt: editDate ? new Date(editDate).toISOString() : undefined,
      });
    }
    setEditingId(null);
  };

  const tabs: { id: TodoTab; label: string; count: number }[] = [
    { id: 'today', label: '今日', count: counts.today },
    { id: 'upcoming', label: '即将到期', count: counts.upcoming },
    { id: 'all', label: '未完成', count: counts.all },
    { id: 'completed', label: '已完成', count: counts.completed },
  ];

  const batch = useBatch(filteredTodos, 'todos', run);
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="hidden md:block text-[15px] leading-9 font-semibold tracking-tight text-[var(--nota-text)]">
              待办管理
            </h1>
            <p className="text-xs text-[var(--nota-text-muted)] mt-0.5">
              集中查看便签里的行动，也可以手动添加。
            </p>
          </div>
        </div>

        {/* Segmented Category Tabs */}
        <div className="section-tabs">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={active}
              >
                <span>{tab.label}</span>
                <span className="font-mono-tabular text-[11px] text-[var(--nota-text-muted)]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Manual Add Row */}
        <form
          onSubmit={handleAdd}
          className="mb-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]"
        >
          <div className="flex items-center gap-2 flex-1 px-1">
            <Plus className="w-4 h-4 text-[var(--nota-text-muted)] shrink-0" />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="新增手动待办事项..."
              className="flex-1 bg-transparent text-sm text-[var(--nota-text)] placeholder:text-[var(--nota-caption)] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <Choice<typeof newDuePreset>
              label="截止日期"
              value={newDuePreset}
              options={
                [
                  { value: 'today', label: '今天 18:00' },
                  { value: 'tomorrow', label: '明天 18:00' },
                  { value: 'none', label: '无截止时间' },
                ] as const
              }
              onChange={setNewDuePreset}
            />
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--nota-cta)] hover:bg-[var(--nota-cta-hover)] disabled:opacity-40 text-[var(--nota-cta-fg)] text-xs font-medium transition-colors whitespace-nowrap"
            >
              添加
            </button>
          </div>
        </form>

        {/* Clean High-Density Task List */}
        {batch.bar}
        {filteredTodos.length === 0 ? (
          <div className="px-6 py-12 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <CheckSquare className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-2.5 opacity-60" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">当前分类下暂无待办</div>
            <p className="text-xs text-[var(--nota-text-muted)]">在便签里写下计划，或在上方直接添加。</p>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] divide-y divide-[var(--nota-border)]">
            {filteredTodos.map((todo) => {
              const isEditing = editingId === todo.id;
              return (
                <div
                  key={todo.id}
                  className="group px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--nota-surface-sub)]/50 transition-colors"
                >
                  {batch.check(todo)}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      aria-pressed={todo.status === 'completed'}
                      onClick={() => onToggleTodo(todo.id)}
                      className={`todo-check mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        todo.status === 'completed'
                          ? 'bg-[var(--nota-accent)] border-[var(--nota-accent)] text-[var(--nota-accent-fg)]'
                          : 'border-[var(--nota-border-strong)] hover:border-[var(--nota-accent)]'
                      }`}
                      aria-label={todo.status === 'completed' ? '取消完成' : '标记完成'}
                    >
                      {todo.status === 'completed' && <Check className="w-3 h-3" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-[var(--nota-accent)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="datetime-local"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="px-2 py-1 text-xs font-mono-tabular rounded border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)]"
                            />
                            <button
                              type="button"
                              onClick={() => saveEdit(todo.id)}
                              className="px-3 py-1 rounded bg-[var(--nota-cta)] text-[var(--nota-cta-fg)] text-xs font-medium"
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
                            className={`text-sm leading-snug ${
                              todo.status === 'completed'
                                ? 'line-through text-[var(--nota-text-muted)]'
                                : 'text-[var(--nota-text)]'
                            }`}
                          >
                            {todo.title}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--nota-text-muted)]">
                            {todo.dueAt && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Calendar className="w-3 h-3" />
                                <span>{formatDateTimeReadable(todo.dueAt, timezone)}</span>
                              </span>
                            )}
                            {todo.aiGenerated ? (
                              <span className="inline-flex items-center gap-1 text-[var(--nota-text-secondary)]">
                                {todo.dueAt && <span aria-hidden="true">·</span>}
                                <Bot className="w-3 h-3" />
                                <span>AI 创建</span>
                              </span>
                            ) : (
                              <span>{todo.dueAt && <span aria-hidden="true">· </span>}手动创建</span>
                            )}

                            {todo.sourceNoteId && todo.sourceNoteTitle && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => onJumpToNote(todo.sourceNoteId!)}
                                  className="inline-flex items-center gap-1 text-[var(--nota-text-secondary)] hover:text-[var(--nota-accent)] hover:underline truncate max-w-[240px]"
                                >
                                  <span className="truncate">来自「{todo.sourceNoteTitle}」</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startEdit(todo)}
                        className="p-1.5 rounded text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
                        aria-label="编辑待办"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTodo(todo.id)}
                        className="p-1.5 rounded text-[var(--nota-text-muted)] hover:text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)]"
                        aria-label="删除待办"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
