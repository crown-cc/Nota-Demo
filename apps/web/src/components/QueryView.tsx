import React, { useState } from 'react';
import { ArrowRight, ExternalLink, FileSearch, Loader2, Search, Sparkles } from 'lucide-react';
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

const SAMPLE_QUESTIONS = [
  '上个月和张总讨论的报价是多少？',
  '关于法务和合同协议有哪些待确认事项？',
  '硬件样机和 6 周发版排期是怎么对齐的？',
  '上季度去东京出差的酒店报销单在哪？',
];

export function QueryView({
  queryHistory,
  quota,
  timezone,
  onAskQuestion,
  onJumpToNote,
}: QueryViewProps) {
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
      <div className="max-w-3xl mx-auto px-5 md:px-8 py-6 pb-24 md:pb-12">
        <div className="mb-5">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="hidden md:block text-xl font-semibold tracking-tight text-[var(--nota-text)]">
              历史问答
            </h1>
            <span className="text-xs font-mono-tabular text-[var(--nota-text-muted)]">
              {quota.isUnlimited ? 'Pro 不限额度' : `每次问答计 1 次 · 剩 ${remaining}/${quota.limit}`}
            </span>
          </div>
          <p className="text-xs text-[var(--nota-text-muted)] mt-1 leading-relaxed">
            仅在当前账户的历史便签中检索并生成有原文依据的回答。若历史记录中无可靠依据，系统将明确告知。
          </p>
        </div>

        {/* Search Input */}
        <form
          onSubmit={(e) => handleSubmit(e)}
          className="p-3 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] focus-within:border-[var(--nota-border-strong)] transition-colors mb-4"
        >
          <div className="flex items-center gap-2.5">
            <Search className="w-4 h-4 text-[var(--nota-text-muted)] shrink-0" />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="例如：上个月和张总讨论的报价是多少？"
              className="flex-1 bg-transparent text-sm text-[var(--nota-text)] placeholder:text-[var(--nota-text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!question.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--nota-cta)] hover:bg-[var(--nota-cta-hover)] disabled:opacity-35 text-[var(--nota-cta-fg)] text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <span>检索回答</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* Suggested Queries */}
        <div className="mb-7">
          <div className="text-[11px] font-medium text-[var(--nota-text-muted)] mb-2">
            快捷示例提问（点击直接检索）
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSubmit(undefined, q)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs text-[var(--nota-text-secondary)] hover:text-[var(--nota-text)] hover:border-[var(--nota-border-strong)] transition-colors text-left"
              >
                <Sparkles className="w-3 h-3 text-[var(--nota-text-muted)] shrink-0" />
                <span>{q}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Results Stream */}
        {queryHistory.length === 0 ? (
          <div className="py-16 text-center rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
            <FileSearch className="w-8 h-8 text-[var(--nota-text-muted)] mx-auto mb-2.5 opacity-60" />
            <div className="text-sm font-medium text-[var(--nota-text)] mb-1">基于你的个人记录提问</div>
            <p className="text-xs text-[var(--nota-text-muted)] max-w-sm mx-auto">
              可以按日期、主题或人物检索，点击引用查看原文。
            </p>
          </div>
        ) : (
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
        )}
      </div>
    </div>
  );
}
