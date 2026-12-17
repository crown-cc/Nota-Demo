import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileAudio,
  HelpCircle,
  Loader2,
  Mic,
  Type,
} from 'lucide-react';
import { NoteSource, NoteStatus } from '../types/nota';

export function NoteStatusLabel({ status }: { status: NoteStatus }) {
  switch (status) {
    case 'queued':
    case 'transcribing':
    case 'processing': {
      const label = status === 'queued' ? '排队中' : status === 'transcribing' ? '转写中' : '整理中';
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nota-accent)] whitespace-nowrap shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    }
    case 'waiting_input':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nota-warn)] whitespace-nowrap shrink-0">
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>待澄清</span>
        </span>
      );
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nota-warn)] whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>部分完成</span>
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--nota-danger)] whitespace-nowrap shrink-0">
          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>处理失败</span>
        </span>
      );
    case 'succeeded':
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs text-[var(--nota-text-muted)] whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--nota-success)]" aria-hidden="true" />
          <span>已完成</span>
        </span>
      );
  }
}

export function NoteSourceMeta({ source }: { source: NoteSource }) {
  if (source === 'voice') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
        <Mic className="w-3 h-3" aria-hidden="true" />
        <span>录音</span>
      </span>
    );
  }
  if (source === 'upload') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
        <FileAudio className="w-3 h-3" aria-hidden="true" />
        <span>音频文件</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
      <Type className="w-3 h-3" aria-hidden="true" />
      <span>文字</span>
    </span>
  );
}
