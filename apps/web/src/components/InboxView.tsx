import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Choice } from './Choice';
import { useBatch } from './Actions';
import type { Run } from './CalendarView';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Menu,
  List,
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
import { formatDateFull, formatDuration, getDateGroupLabel } from '../utils/date';
import { RecorderStudio } from './RecorderStudio';
import { NoteSourceMeta, NoteStatusLabel } from './StatusIndicator';

function FeedItems({ children }: { children: React.ReactNode }) {
  const [list] = useAutoAnimate<HTMLDivElement>({ duration: 210 });
  return (
    <div ref={list} className="space-y-2.5">
      {children}
    </div>
  );
}
export type InboxFilterTab = 'all' | 'processing' | 'waiting_input' | 'succeeded' | 'archived';

interface InboxViewProps {
  onSearchAI: (q: string) => void;
  onMenu: () => void;
  unread: number;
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
  onSearchAI,
  onMenu,
  unread,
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
  const composer = useRef<HTMLTextAreaElement>(null);
  function insert(prefix: string) {
    const el = composer.current;
    if (!el) return;
    const start = el.selectionStart;
    const add = prefix === '• ' && start && composerText[start - 1] !== '\n' ? '\n' + prefix : prefix;
    const next = composerText.slice(0, start) + add + composerText.slice(el.selectionEnd);
    setComposerText(next);
    localStorage.setItem(draftKey, next);
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(start + add.length, start + add.length));
  }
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
  const [ai, setAI] = useState(false);
  const [quick, setQuick] = useState<'' | '今天的便签' | '语音记录' | '需要跟进'>('');
  const [question, setQuestion] = useState('');
  const [searching, setSearching] = useState(false);
  const searchValue = ai ? question : searchQuery;
  const updateSearch = ai ? setQuestion : setSearchQuery;
  function submitSearch() {
    if (ai && question.trim()) onSearchAI(question.trim());
    else if (!ai) searchInputRef.current?.blur();
  }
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
    const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: user.timezone });
    const today = calendar.format(new Date());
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

      if (quick === '今天的便签' && calendar.format(new Date(n.recordedAt)) !== today) return false;
      if (quick === '语音记录' && n.source === 'text') return false;
      if (quick === '需要跟进' && !['waiting_input', 'partial', 'failed'].includes(n.status))
        return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay =
          `${n.title} ${n.summary || ''} ${n.editedTranscript || n.transcript} ${n.rawText} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, filterTab, selectedTag, sourceFilter, searchQuery, quick, user.timezone]);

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
        <div className="feed-head">
          <button className="mobile-menu md:hidden" type="button" onClick={onMenu} aria-label="打开菜单">
            <Menu size={20} />
            {unread > 0 && <i />}
          </button>
          <div className="feed-title">
            <Choice<InboxFilterTab>
              label="便签状态"
              options={Object.entries(FILTER_LABELS).map(([value, label]) => ({
                value: value as InboxFilterTab,
                label,
              }))}
              value={filterTab}
              onChange={setFilterTab}
            />
          </div>
          <div
            className="feed-search"
            data-open={searching}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                setSearching(false);
                setAI(false);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                searchInputRef.current?.blur();
                setSearching(false);
                setAI(false);
              }
            }}
          >
            <Search size={17} onClick={() => searchInputRef.current?.focus()} />
            <input
              ref={searchInputRef}
              aria-label="搜索便签"
              placeholder={searching ? '' : '⌘+K'}
              onFocus={() => setSearching(true)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Tab' && !e.shiftKey) {
                  e.preventDefault();
                  setAI(!ai);
                }
                if (e.key === 'Enter') submitSearch();
              }}
              value={searchValue}
              onChange={(e) => updateSearch(e.target.value)}
            />
            {searchValue && (
              <button
                aria-label="清空搜索"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  updateSearch('');
                  searchInputRef.current?.focus();
                }}
              >
                <X size={15} />
              </button>
            )}
            {searching ? (
              <>
                {!searchValue && <small>按 Tab 切换模式</small>}
                <div className="search-modes">
                  {['搜索', 'AI 搜索'].map((label, i) => (
                    <button
                      key={label}
                      aria-pressed={ai === !!i}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setAI(!!i);
                        searchInputRef.current?.focus();
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="search-suggestions" onMouseDown={(e) => e.preventDefault()}>
                  {ai ? (
                    <button disabled={!question.trim()} onClick={submitSearch}>
                      在历史便签中提问{question.trim() ? ' ↵' : '，输入问题后按回车'}
                    </button>
                  ) : searchQuery.trim() ? (
                    <button onClick={submitSearch}>查看 {filteredNotes.length} 条匹配便签</button>
                  ) : (
                    <>
                      <p>快捷搜索</p>
                      {(['今天的便签', '语音记录', '需要跟进'] as const).map((label) => (
                        <button
                          key={label}
                          onClick={() => {
                            setQuick(label);
                            setFilterTab('all');
                            setSourceFilter('all');
                            searchInputRef.current?.blur();
                            setSearching(false);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </>
            ) : (
              <Choice<NoteSource | 'all'>
                label="按来源筛选"
                icon={
                  <SlidersHorizontal
                    size={17}
                    className={sourceFilter === 'all' ? '' : 'text-[var(--nota-accent)]'}
                  />
                }
                value={sourceFilter}
                onChange={setSourceFilter}
                options={
                  [
                    { label: '全部来源', value: 'all' },
                    { label: '仅看录音', value: 'voice' },
                    { label: '仅看文字', value: 'text' },
                    { label: '音频文件', value: 'upload' },
                  ] as const
                }
              />
            )}
          </div>
        </div>
        {selectedTag && (
          <button className="tag-clear" onClick={onClearTag}>
            #{selectedTag}
            <X size={14} />
          </button>
        )}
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
            <form onSubmit={handleTextSubmit} className="composer">
              <textarea
                ref={composer}
                rows={3}
                aria-label="便签内容"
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
                placeholder="现在的想法是…"
                className="w-full resize-none bg-transparent text-[14px] text-[var(--nota-text)] placeholder:text-[var(--nota-caption)] focus:outline-none leading-relaxed"
              />

              <div className="mt-2 pt-2.5 flex items-center justify-between gap-2">
                <div className="compose-tools">
                  <button
                    type="button"
                    aria-label="录音"
                    title="录音"
                    onClick={() =>
                      window.matchMedia('(max-width:767px)').matches
                        ? onSetShowMobileRecorder(true)
                        : setIsRecordingInline(true)
                    }
                  >
                    <Mic />
                    <span className="hidden sm:inline">录音</span>
                  </button>
                  <button
                    type="button"
                    aria-label="上传音频文件"
                    title="上传音频文件"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload />
                  </button>
                  <i />
                  <button
                    type="button"
                    title="插入标签"
                    aria-label="插入标签"
                    onClick={() => insert('#')}
                  >
                    <Hash />
                  </button>
                  <button
                    type="button"
                    title="插入列表"
                    aria-label="插入列表"
                    onClick={() => insert('• ')}
                  >
                    <List />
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

        <div className="feed-meta" data-selecting={batch.selecting}>
          {!batch.selecting &&
            (quick ? (
              <button onClick={() => setQuick('')}>{quick} ×</button>
            ) : (
              <span>{filteredNotes.length ? filteredNotes.length + ' 条记录' : ''}</span>
            ))}
          {batch.bar}
        </div>
        {groupedNotes.length === 0 ? (
          <div className="empty-notes py-20 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <InboxIcon className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-3 opacity-50" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">
              {quick || searchQuery || selectedTag ? '没有匹配的便签' : '从第一条便签开始'}
            </div>
            <p className="text-xs text-[var(--nota-text-muted)] mb-4">
              {quick || searchQuery || selectedTag
                ? '可以尝试清除搜索词或标签筛选。'
                : '写下想法或录一段话，自动整理成摘要和待办。'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedNotes.map((group) => (
              <section key={group.label} className="space-y-2.5">
                <div className="group-label">{group.label}</div>

                <FeedItems>
                  {group.items.map((note) => {
                    const selected = selectedNoteId === note.id;
                    const noteTodos = todos.filter((t) => t.sourceNoteId === note.id);
                    const noteReminders = reminders.filter((r) => r.sourceNoteId === note.id);
                    const events = calendar.filter((x) => x.sourceNoteId === note.id);
                    const actionCount = events.length + noteTodos.length + noteReminders.length;

                    return (
                      <article
                        key={note.id}
                        onClick={() => (batch.selecting ? batch.toggle(note.id) : onSelectNote(note.id))}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            batch.selecting ? batch.toggle(note.id) : onSelectNote(note.id);
                          }
                        }}
                        className={`note-paper group rounded-xl border p-4 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--nota-border-strong)] bg-[var(--nota-surface)] shadow-xs'
                            : 'border-transparent bg-[var(--nota-surface)] hover:border-[var(--nota-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-2.5">
                          <div className="flex items-center gap-2 text-xs text-[var(--nota-caption)] min-w-0">
                            {batch.check(note)}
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
                              hidden={batch.selecting}
                              className="archive-note opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-opacity"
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
                </FeedItems>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet Recorder */}
      {showMobileRecorder && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-[var(--nota-scrim)] backdrop-blur-xs"
            onClick={() => onSetShowMobileRecorder(false)}
          />
          <div className="recorder-sheet relative z-10 pb-safe bg-[var(--nota-surface)] rounded-t-2xl">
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
