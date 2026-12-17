import { useBatch } from './Actions';
import type { Run } from './CalendarView';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Clock,
  FileAudio,
  Hash,
  Inbox as InboxIcon,
  Mic,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  AudioAsset,
  NoteItem,
  NoteSource,
  QuotaState,
  ReminderItem,
  TodoItem,
  UserAccount,
} from '../types/nota';
import {
  formatDateFull,
  formatDuration,
  formatHeaderDate,
  getDateGroupLabel,
  getGreetingByHour,
} from '../utils/date';
import { RecorderStudio } from './RecorderStudio';
import { NoteSourceMeta, NoteStatusLabel } from './StatusIndicator';

export type InboxFilterTab = 'all' | 'processing' | 'waiting_input' | 'succeeded' | 'archived';

interface InboxViewProps {
  calendar: import('../types/nota').CalendarEntry[];
  run: Run;
  user: UserAccount;
  quota: QuotaState;
  notes: NoteItem[];
  todos: TodoItem[];
  reminders: ReminderItem[];
  selectedNoteId: string | null;
  selectedTag: string | null;
  onClearTag: () => void;
  onSelectTag: (tag: string) => void;
  onSelectNote: (noteId: string) => void;
  onSubmitTextNote: (text: string) => void;
  onSubmitAudioNote: (payload: {
    audio: AudioAsset;
    source: 'voice' | 'upload';
    transcriptHint?: string;
  }) => void;
  onToggleArchive: (noteId: string) => void;
  showMobileRecorder: boolean;
  onSetShowMobileRecorder: (v: boolean) => void;
}

const FILTER_LABELS: Record<InboxFilterTab, string> = {
  all: '全部便签',
  processing: '处理中',
  waiting_input: '待确认',
  succeeded: '已完成',
  archived: '已归档',
};

export function InboxView({
  calendar,
  run,
  user,
  quota,
  notes,
  todos,
  reminders,
  selectedNoteId,
  selectedTag,
  onClearTag,
  onSelectTag,
  onSelectNote,
  onSubmitTextNote,
  onSubmitAudioNote,
  onToggleArchive,
  showMobileRecorder,
  onSetShowMobileRecorder,
}: InboxViewProps) {
  const draftKey = 'draft:' + user.id;
  const [composerText, setComposerText] = useState(() => localStorage.getItem(draftKey) || '');
  const [isRecordingInline, setIsRecordingInline] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<InboxFilterTab>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | NoteSource>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Cmd/Ctrl+K focuses search like flomo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const remaining = Math.max(0, quota.limit - quota.used - quota.reserved);
  const greeting = getGreetingByHour(user.timezone);
  const todayLabel = formatHeaderDate(user.timezone);

  const handleTextSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = composerText.trim();
    if (!trimmed) return;
    onSubmitTextNote(trimmed);
    setComposerText('');
    localStorage.removeItem(draftKey);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const asset: AudioAsset = {
      id: `aud_up_${Date.now()}`,
      fileName: file.name,
      mimeType: file.type || 'audio/mpeg',
      durationSec: 0,
      waveformPeaks: [],
      objectUrl,
    };
    onSubmitAudioNote({ audio: asset, source: 'upload' });
    e.target.value = '';
  };

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (filterTab === 'archived') {
        if (!n.archived) return false;
      } else {
        if (n.archived) return false;
        if (filterTab === 'processing') {
          if (!['queued', 'transcribing', 'processing'].includes(n.status)) return false;
        } else if (filterTab === 'waiting_input') {
          if (n.status !== 'waiting_input' && n.status !== 'partial' && n.status !== 'failed')
            return false;
        } else if (filterTab === 'succeeded') {
          if (n.status !== 'succeeded') return false;
        }
      }

      if (selectedTag && !n.tags.includes(selectedTag)) return false;
      if (sourceFilter !== 'all' && n.source !== sourceFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay =
          `${n.title} ${n.summary || ''} ${n.editedTranscript || n.transcript} ${n.rawText} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, filterTab, selectedTag, sourceFilter, searchQuery]);

  const batch = useBatch(filteredNotes, 'notes', run);
  const groupedNotes = useMemo(() => {
    const groups: Record<'今天' | '昨天' | '更早', NoteItem[]> = {
      今天: [],
      昨天: [],
      更早: [],
    };
    filteredNotes.forEach((n) => {
      const label = getDateGroupLabel(n.recordedAt, user.timezone);
      groups[label].push(n);
    });
    return (['今天', '昨天', '更早'] as const)
      .map((label) => ({ label, items: groups[label] }))
      .filter((g) => g.items.length > 0);
  }, [filteredNotes, user.timezone]);

  return (
    <div className="h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-3 sm:px-6 pt-0 md:pt-3 pb-24 md:pb-14">
        {/* Flomo-style Single Clean Top Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 min-w-0 relative">
            <button
              type="button"
              onClick={() => setFilterMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-normal text-[var(--nota-text-secondary)] md:text-[15px] md:font-semibold hover:opacity-80 transition-opacity whitespace-nowrap"
            >
              <span>
                <span className="hidden md:inline">{FILTER_LABELS[filterTab]}</span>
                <span className="md:hidden">
                  {filterTab === 'all' ? '筛选' : FILTER_LABELS[filterTab]}
                </span>
              </span>
              <ChevronDown className="w-4 h-4 text-[var(--nota-text-muted)]" />
            </button>

            {filterMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setFilterMenuOpen(false)} />
                <div className="absolute left-0 top-8 z-30 w-36 py-1 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] shadow-lg">
                  {(Object.keys(FILTER_LABELS) as InboxFilterTab[]).map((tabKey) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => {
                        setFilterTab(tabKey);
                        setFilterMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${
                        filterTab === tabKey
                          ? 'text-[var(--nota-accent)] font-medium bg-[var(--nota-accent-soft)]'
                          : 'text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)]'
                      }`}
                    >
                      {FILTER_LABELS[tabKey]}
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedTag && (
              <button
                type="button"
                onClick={onClearTag}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--nota-surface-hover)] text-[var(--nota-text)] text-xs font-medium hover:opacity-80 whitespace-nowrap"
              >
                <Hash className="w-3 h-3 text-[var(--nota-text-muted)]" />
                <span>{selectedTag}</span>
                <X className="w-3 h-3 text-[var(--nota-text-muted)]" />
              </button>
            )}
          </div>

          {/* Compact Search + Source Filter Bar */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-none relative">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--nota-surface-hover)]/80 border border-transparent focus-within:bg-[var(--nota-surface)] focus-within:border-[var(--nota-border-strong)] transition-colors flex-1 min-w-0 md:flex-none md:w-60 md:max-w-[26vw]">
              <Search className="w-3.5 h-3.5 text-[var(--nota-text-muted)] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索"
                className="w-full bg-transparent text-xs text-[var(--nota-text)] placeholder:text-[var(--nota-caption)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[var(--nota-text-muted)] hover:text-[var(--nota-text)]"
                  aria-label="清空搜索"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSourceMenuOpen((v) => !v)}
              className={`p-2 rounded-lg transition-colors ${
                sourceFilter !== 'all'
                  ? 'bg-[var(--nota-active-nav)] text-[var(--nota-text)]'
                  : 'bg-[var(--nota-surface-hover)]/80 text-[var(--nota-text-muted)] hover:text-[var(--nota-text)]'
              }`}
              title="按来源筛选"
              aria-label="按来源筛选"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {sourceMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setSourceMenuOpen(false)} />
                <div className="absolute right-0 top-9 z-30 w-32 py-1 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] shadow-lg">
                  {(
                    [
                      ['all', '全部来源'],
                      ['voice', '仅看录音'],
                      ['text', '仅看文字'],
                      ['upload', '音频文件'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setSourceFilter(val);
                        setSourceMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${
                        sourceFilter === val
                          ? 'text-[var(--nota-accent)] font-medium bg-[var(--nota-accent-soft)]'
                          : 'text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Flomo-style Spacious Quick Capture Box */}
        <div className="mb-4 md:mb-6">
          {isRecordingInline ? (
            <RecorderStudio
              userId={user.id}
              mode="inline"
              onCancel={() => setIsRecordingInline(false)}
              onSubmitRecording={({ audio, transcriptHint }) => {
                setIsRecordingInline(false);
                onSubmitAudioNote({ audio, source: 'voice', transcriptHint });
              }}
            />
          ) : (
            <form
              onSubmit={handleTextSubmit}
              className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-4 focus-within:border-[var(--nota-border-strong)] transition-colors"
            >
              <textarea
                rows={3}
                value={composerText}
                onChange={(e) => {
                  setComposerText(e.target.value);
                  localStorage.setItem(draftKey, e.target.value);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleTextSubmit();
                  }
                }}
                placeholder="现在的想法是..."
                className="w-full resize-none bg-transparent text-[14px] text-[var(--nota-text)] placeholder:text-[var(--nota-caption)] focus:outline-none leading-relaxed"
              />

              <div className="mt-2 pt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsRecordingInline(true)}
                    className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                    title="开始语音记录"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>录音</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                    title="上传音频文件"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">音频文件</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline text-[11px] font-mono-tabular text-[var(--nota-text-muted)]">
                    {quota.isUnlimited ? 'Pro 无限' : `今日剩 ${remaining}/${quota.limit}`}
                  </span>
                  <button
                    type="submit"
                    disabled={!composerText.trim()}
                    aria-label="发送并 AI 整理"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--nota-cta)] hover:bg-[var(--nota-cta-hover)] disabled:bg-[var(--nota-surface-hover)] disabled:text-[var(--nota-text-muted)] disabled:cursor-not-allowed text-[var(--nota-cta-fg)] transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Quiet Greeting & Date Anchor */}
        <div className="items-center justify-between hidden md:flex text-xs text-[var(--nota-caption)] mb-3 px-0.5">
          <span>
            {greeting}，{user.name} · {todayLabel}
          </span>
          <span className="font-mono-tabular">{filteredNotes.length} 条记录</span>
        </div>

        {batch.bar}
        {groupedNotes.length === 0 ? (
          <div className="py-20 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <InboxIcon className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-3 opacity-50" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">
              {searchQuery || selectedTag ? '没有匹配的便签' : '这里还没有记录'}
            </div>
            <p className="text-xs text-[var(--nota-text-muted)] mb-4">
              {searchQuery || selectedTag
                ? '可以尝试清除搜索词或标签筛选。'
                : '在上方写下想法或点击录音，Nota 会自动整理摘要与行动。'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedNotes.map((group) => (
              <section key={group.label} className="space-y-2.5">
                <div className="text-[11px] font-medium text-[var(--nota-caption)] px-1">
                  {group.label}
                </div>

                <div className="space-y-2.5">
                  {group.items.map((note) => {
                    const selected = selectedNoteId === note.id;
                    const noteTodos = todos.filter((t) => t.sourceNoteId === note.id);
                    const noteReminders = reminders.filter((r) => r.sourceNoteId === note.id);
                    const events = calendar.filter((x) => x.sourceNoteId === note.id);
                    const actionCount = events.length + noteTodos.length + noteReminders.length;

                    return (
                      <article
                        key={note.id}
                        onClick={() => onSelectNote(note.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectNote(note.id);
                          }
                        }}
                        className={`group rounded-xl border p-4 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--nota-border-strong)] bg-[var(--nota-surface)] shadow-xs'
                            : 'border-transparent bg-[var(--nota-surface)] hover:border-[var(--nota-border-strong)]'
                        }`}
                      >
                        {batch.check(note)}
                        <div className="flex items-center justify-between gap-3 mb-2.5">
                          <div className="flex items-center gap-2 text-xs text-[var(--nota-caption)] min-w-0">
                            <span className="font-mono-tabular">
                              {formatDateFull(note.recordedAt, user.timezone)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <NoteSourceMeta source={note.source} />
                            {note.status !== 'succeeded' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <NoteStatusLabel status={note.status} />
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleArchive(note.id);
                              }}
                              title={note.archived ? '取消归档' : '归档'}
                              aria-label={note.archived ? '取消归档' : '归档'}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-opacity"
                            >
                              {note.archived ? (
                                <ArchiveRestore className="w-3.5 h-3.5" />
                              ) : (
                                <Archive className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Title & Body */}
                        <h3 className="text-[15px] font-medium text-[var(--nota-text)] leading-snug mb-1.5">
                          {note.title}
                        </h3>
                        <p className="text-[14px] text-[var(--nota-text)] leading-[1.68]">
                          {note.summary || note.transcript || note.rawText}
                        </p>

                        {/* Inline Tags (flomo quiet style #tag) */}
                        {note.tags.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-2.5">
                            {note.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectTag(tag);
                                }}
                                className="text-xs text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] transition-colors"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Compact Audio / Action Footer */}
                        {(note.audio || actionCount > 0 || note.status === 'waiting_input') && (
                          <div className="mt-3.5 pt-3 border-t border-[var(--nota-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nota-text-muted)]">
                            <div className="flex flex-wrap items-center gap-3">
                              {note.audio && (
                                <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                                  <FileAudio className="w-3.5 h-3.5 text-[var(--nota-text-secondary)]" />
                                  <span>{formatDuration(note.audio.durationSec)}</span>
                                </span>
                              )}
                              {events.length > 0 && <span>{events.length} 项日程</span>}
                              {noteTodos.length > 0 && <span>已生成 {noteTodos.length} 项待办</span>}
                              {noteReminders.length > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>{noteReminders.length} 条提醒</span>
                                </span>
                              )}
                              {note.status === 'waiting_input' && (
                                <span className="text-[var(--nota-warn)] font-medium">
                                  等待补充确认时间
                                </span>
                              )}
                            </div>

                            <span className="inline-flex items-center gap-0.5 text-[var(--nota-text-muted)] group-hover:text-[var(--nota-text)] transition-colors">
                              <span>详情与轨迹</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet Recorder */}
      {showMobileRecorder && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => onSetShowMobileRecorder(false)}
          />
          <div className="relative z-10 pb-safe bg-[var(--nota-surface)] rounded-t-2xl">
            <RecorderStudio
              userId={user.id}
              mode="sheet"
              onCancel={() => onSetShowMobileRecorder(false)}
              onSubmitRecording={({ audio, transcriptHint }) => {
                onSetShowMobileRecorder(false);
                onSubmitAudioNote({ audio, source: 'voice', transcriptHint });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
