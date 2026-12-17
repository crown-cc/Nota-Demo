import React, { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  BookOpen,
  ListChecks,
  Lightbulb,
  CalendarDays,
  Search,
  MessagesSquare,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { HistoryQueryResult, QuotaState } from '../types/nota';
import { formatDateFull } from '../utils/date';
import { NoteSourceMeta } from './StatusIndicator';

interface QueryViewProps {
  queryHistory: HistoryQueryResult[];
  quota: QuotaState;
  timezone: string;
  onAskQuestion: (question: string) => void;
  onJumpToNote: (noteId: string) => void;
}

const prompts = [
  ['回顾', '本周足迹', '这周我记录了哪些重要的事？', BookOpen, 'mint'],
  ['行动', '未完的事', '最近有哪些提到但还需要跟进的事？', ListChecks, 'peach'],
  ['回顾', '灵感合集', '最近一个月有哪些值得重看的想法？', Lightbulb, 'gold'],
  ['行动', '日程线索', '便签里提到了哪些接下来的日程？', CalendarDays, 'blue'],
  ['查找', '决定回溯', '最近做了哪些决定，原因是什么？', Search, 'violet'],
  ['查找', '沟通记录', '最近和别人讨论过哪些问题？', MessagesSquare, 'rose'],
] as const;
export function QueryView({
  queryHistory,
  quota,
  timezone,
  onAskQuestion,
  onJumpToNote,
}: QueryViewProps) {
  const [category, setCategory] = useState('精选');
  const [question, setQuestion] = useState('');
  const remaining = Math.max(0, quota.limit - quota.used - quota.reserved);

  const handleSubmit = (e?: React.FormEvent, customQuestion?: string) => {
    if (e) e.preventDefault();
    const target = (customQuestion ?? question).trim();
    if (!target) return;
    onAskQuestion(target);
    if (!customQuestion) setQuestion('');
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-12">
        <h1 className="hidden md:block text-[15px] leading-9 font-semibold">历史问答</h1>
        <div className="query-lead">
          <Sparkles className="mx-auto mb-3 text-[var(--nota-accent)]" size={28} />
          <h2 className="font-medium text-lg">从便签里找回线索</h2>
          <p className="mt-1 text-xs text-[var(--nota-text-muted)]">
            根据你的记录回答，点击引用可查看原文
          </p>
        </div>
        <form
          onSubmit={handleSubmit}
          className="query-composer rounded-2xl bg-[var(--nota-surface)] p-3.5 border border-[var(--nota-border)] focus-within:border-[var(--nota-accent)]"
        >
          <textarea
            aria-label="历史问题"
            value={question}
            rows={2}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            className="w-full resize-none text-sm outline-none bg-transparent"
            placeholder="想找回哪段记录？"
          />
          <div className="flex items-center justify-between mt-2 text-xs text-[var(--nota-text-muted)]">
            <span>{quota.isUnlimited ? 'Pro 不限次数' : `每次 1 次 · 今日剩余 ${remaining} 次`}</span>
            <button
              disabled={!question.trim()}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-2 bg-[var(--nota-cta)] enabled:hover:bg-[var(--nota-cta-hover)] text-[var(--nota-cta-fg)] disabled:bg-[var(--nota-surface-hover)] disabled:text-[var(--nota-text-muted)]"
            >
              检索回答
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
        <div className="section-tabs mt-5">
          {['精选', '回顾', '行动', '查找'].map((t) => (
            <button key={t} aria-pressed={category === t} onClick={() => setCategory(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          {prompts
            .filter(([group]) => category === '精选' || category === group)
            .map(([, title, q, Icon, tone]) => (
              <button key={title} className={'idea ' + tone} onClick={() => handleSubmit(undefined, q)}>
                <Icon size={19} />
                <strong>{title}</strong>
                <span>{q}</span>
              </button>
            ))}
        </div>
        {queryHistory.length > 0 && (
          <>
            <h2 className="mb-3 text-sm font-medium">最近问答</h2>
            <div className="space-y-6">
              {queryHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-5 space-y-4 animate-nota-in"
                >
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--nota-border)]">
                    <div className="text-sm font-semibold text-[var(--nota-text)]">{item.question}</div>
                    <span className="text-[11px] font-mono-tabular text-[var(--nota-text-muted)] whitespace-nowrap shrink-0">
                      {formatDateFull(item.createdAt, timezone)}
                    </span>
                  </div>

                  {item.errorMessage && (
                    <p role="alert" className="text-sm text-[var(--nota-danger)]">
                      {item.errorMessage}
                    </p>
                  )}
                  <div className="space-y-1.5">
                    {item.searchSteps.map((step, idx) => {
                      const isLastActive =
                        idx === item.searchSteps.length - 1 &&
                        (item.status === 'searching' || item.status === 'streaming');
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-xs text-[var(--nota-text-muted)]"
                        >
                          {isLastActive ? (
                            <Loader2 className="w-3.5 h-3.5 text-[var(--nota-accent)] animate-spin shrink-0" />
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--nota-accent)]/60 ml-1 mr-1 shrink-0" />
                          )}
                          <span>{step}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Streaming / Final Answer */}
                  {item.status === 'no_result' ? (
                    <div className="p-3.5 rounded-lg bg-[var(--nota-surface-sub)] border border-[var(--nota-border)] text-xs text-[var(--nota-text-secondary)] leading-relaxed">
                      {item.answer}
                    </div>
                  ) : (
                    item.answer && (
                      <div className="text-sm text-[var(--nota-text)] leading-relaxed whitespace-pre-wrap">
                        {item.answer}
                        {item.status === 'streaming' && (
                          <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-[var(--nota-accent)] animate-pulse" />
                        )}
                      </div>
                    )
                  )}

                  {/* Grounded Citations */}
                  {item.citations.length > 0 && (
                    <div className="pt-3 border-t border-[var(--nota-border)] space-y-2">
                      <div className="text-[11px] font-medium text-[var(--nota-text-muted)]">
                        引用原文与关联便签（点击核对）
                      </div>
                      <div className="space-y-2">
                        {item.citations.map((cit) => (
                          <button
                            key={cit.noteId}
                            type="button"
                            onClick={() => onJumpToNote(cit.noteId)}
                            className="w-full text-left p-3 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] hover:border-[var(--nota-border-strong)] transition-colors group"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-medium text-[var(--nota-text)] truncate">
                                {cit.noteTitle}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 text-[var(--nota-text-muted)] group-hover:text-[var(--nota-text)] shrink-0" />
                            </div>
                            <p className="text-xs text-[var(--nota-text-secondary)] line-clamp-2 leading-relaxed mb-1.5">
                              「{cit.excerpt}」
                            </p>
                            <div className="flex items-center gap-1.5 text-[11px] text-[var(--nota-text-muted)]">
                              <span className="font-mono-tabular">
                                {formatDateFull(cit.recordedAt, timezone)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <NoteSourceMeta source={cit.source} />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
