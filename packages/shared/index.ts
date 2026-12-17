export type NavSection =
  'assistant' | 'calendar' | 'inbox' | 'todos' | 'reminders' | 'query' | 'settings';

export type ThemeMode = 'light' | 'dark';

export type NoteSource = 'voice' | 'text' | 'upload';

export type NoteStatus =
  'queued' | 'transcribing' | 'processing' | 'waiting_input' | 'succeeded' | 'partial' | 'failed';

export type AgentToolName =
  | 'create_event'
  | 'find_items'
  | 'change_item'
  | 'save_note_summary'
  | 'create_todo'
  | 'create_reminder'
  | 'search_notes'
  | 'ask_user';

export interface AgentStep {
  id: string;
  seq: number;
  stage: 'understand' | 'transcribe' | 'tool_call' | 'finalize';
  label: string;
  toolName?: AgentToolName;
  paramsSummary?: string;
  resultSummary?: string;
  status: 'running' | 'completed' | 'failed' | 'waiting';
  durationMs?: number;
  timestamp: string;
}

export interface AiSuggestion {
  id: string;
  title: string;
  description: string;
  suggestedDueAt?: string;
  status: 'pending' | 'accepted' | 'dismissed';
}

export interface AudioAsset {
  id: string;
  fileName: string;
  mimeType: string;
  durationSec: number;
  waveformPeaks: number[];
  objectUrl?: string;
}

export interface ClarificationPrompt {
  id: string;
  question: string;
  quickOptions: string[];
  answeredReply?: string;
}

export interface NoteItem {
  assistant?: boolean;
  citations?: HistoryQueryCitation[];
  parentId?: string;
  asrPreview?: string;
  sentences?: { text: string; begin_time: number; speaker_id?: number }[];
  id: string;
  userId: string;
  title: string;
  rawText: string;
  transcript: string;
  editedTranscript?: string;
  source: NoteSource;
  audio?: AudioAsset;
  recordedAt: string;
  updatedAt: string;
  summary?: string;
  keyPoints: string[];
  tags: string[];
  status: NoteStatus;
  archived: boolean;
  errorMessage?: string;
  clarification?: ClarificationPrompt;
  agentTrace: AgentStep[];
  suggestions: AiSuggestion[];
  lastOperationId?: string;
}

export type TodoStatus = 'pending' | 'completed';

export interface TodoItem {
  id: string;
  userId: string;
  title: string;
  status: TodoStatus;
  dueAt?: string;
  sourceNoteId?: string;
  sourceNoteTitle?: string;
  sourceActionId?: string;
  aiGenerated: boolean;
  createdAt: string;
  completedAt?: string;
}

export type ReminderStatus = 'upcoming' | 'triggered' | 'cancelled';

export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly';
export interface CalendarEntry {
  id: string;
  title: string;
  startAt: string;
  status: 'scheduled' | 'cancelled';
  sourceNoteId?: string;
}
export interface ReminderItem {
  eventId?: string;
  repeat?: Repeat;
  id: string;
  userId: string;
  title: string;
  remindAt: string;
  timezone: string;
  status: ReminderStatus;
  sourceNoteId?: string;
  sourceNoteTitle?: string;
  sourceActionId?: string;
  sourceExcerpt?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  reminderId: string;
  noteId?: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  role: string;
  email: string;
  plan: 'free' | 'pro';
  timezone: string;
  avatarInitials: string;
}

export interface QuotaState {
  userId: string;
  bucketDay: string; // Asia/Shanghai YYYY-MM-DD
  used: number; // committed count
  reserved: number; // in-flight count
  limit: number;
  isUnlimited: boolean;
}

export interface HistoryQueryCitation {
  noteId: string;
  noteTitle: string;
  recordedAt: string;
  excerpt: string;
  source: NoteSource;
}

export interface HistoryQueryResult {
  id: string;
  question: string;
  status: 'searching' | 'streaming' | 'completed' | 'no_result' | 'error';
  searchSteps: string[];
  answer: string;
  citations: HistoryQueryCitation[];
  createdAt: string;
  errorMessage?: string;
}

export interface OperationEvent {
  operationId: string;
  noteId: string;
  seq: number;
  type:
    | 'queued'
    | 'transcribing'
    | 'processing'
    | 'tool_started'
    | 'tool_finished'
    | 'waiting_input'
    | 'completed'
    | 'partial'
    | 'failed'
    | 'stopped';
  message: string;
  step?: AgentStep;
  timestamp: string;
}

export interface WorkspaceResources {
  user: UserAccount;
  quota: QuotaState;
  calendar: CalendarEntry[];
  notes: NoteItem[];
  todos: TodoItem[];
  reminders: ReminderItem[];
  notifications: NotificationItem[];
  queryHistory: HistoryQueryResult[];
}
import { z } from 'zod';
export const captureSchema = z
  .object({
    source: z.enum(['text', 'voice', 'upload']),
    rawText: z.string().trim().min(1),
    audio: z
      .object({
        id: z.string().uuid(),
        fileName: z.string().min(1),
        mimeType: z.string(),
        durationSec: z.number().nonnegative(),
        waveformPeaks: z.array(z.number()),
      })
      .optional(),
  })
  .refine((v) => (v.source === 'text' ? !v.audio : !!v.audio));
export type Capture = z.infer<typeof captureSchema>;
export interface UsageTotals {
  operations: number;
  calls: number;
  tokens: string | null;
  unknown_calls: number;
  audio_ms: string | null;
  cost: string | null;
  currency: string | null;
}
export interface UsageSummary {
  periods: (UsageTotals & { period: 'today' | 'month' | 'all' })[];
  groups: (UsageTotals & { model: string; kind: string })[];
  trend: (UsageTotals & { age: number })[];
  operations: {
    operation: string;
    started: string;
    title: string | null;
    tokens: string | null;
    unknown_calls: number;
  }[];
}
export interface UsageDetail {
  operation: string;
  calls: number;
  tools: number;
  unknown_calls: number;
  elapsed_ms: string;
  tokens: string | null;
  input: string | null;
  output: string | null;
  asr_input: string | null;
  asr_output: string | null;
  text_input: string | null;
  text_output: string | null;
  hit: string | null;
  miss: string | null;
  cost: string | null;
  asr_cost: string | null;
  text_cost: string | null;
  requests: {
    id: string;
    model: string;
    kind: string;
    step: number;
    status: string;
    ms: string | null;
    retry: number;
    price: { currency: string } | null;
    input: string | null;
    output: string | null;
    total: string | null;
    hit: string | null;
    miss: string | null;
    reasoning: string | null;
    audio_ms: string | null;
    cost: string | null;
  }[];
}
