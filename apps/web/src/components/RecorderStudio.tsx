import { backup, discard } from '../services/drafts';
import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, Pause, Play, RotateCcw, Square, Trash2, Volume2, X } from 'lucide-react';
import { AudioAsset } from '../types/nota';
import { formatDuration } from '../utils/date';

type RecorderPhase = 'recording' | 'paused' | 'preview' | 'submitting';

interface RecorderStudioProps {
  userId: string;
  mode: 'inline' | 'sheet';
  onCancel: () => void;
  onSubmitRecording: (payload: { audio: AudioAsset; transcriptHint?: string }) => void;
}

const BAR_COUNT = 36;

export function RecorderStudio({
  userId,
  mode,
  onCancel: close,
  onSubmitRecording,
}: RecorderStudioProps) {
  const [key] = useState(() => crypto.randomUUID());
  const cancelledDraft = useRef(false);
  function onCancel() {
    cancelledDraft.current = true;
    void discard(key);
    close();
  }
  const [phase, setPhase] = useState<RecorderPhase>('recording');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(BAR_COUNT).fill(0.18));
  const [micMode, setMicMode] = useState<'real' | 'error' | 'pending'>('pending');
  const [recordedUrl, setRecordedUrl] = useState<string | undefined>(undefined);
  const [recordedMime, setRecordedMime] = useState<string>('audio/webm');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewSec, setPreviewSec] = useState(0);
  const [spokenMemoHint, setSpokenMemoHint] = useState<string>('');
  const [submitStageText, setSubmitStageText] = useState<string>('正在上传音频分片...');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const peaksHistoryRef = useRef<number[]>([]);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Initialize microphone & MediaRecorder on mount
  useEffect(() => {
    let cancelled = false;

    async function startCapture() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) setMicMode('error');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Analyser for real live waveform
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
        }

        // MediaRecorder
        const mime =
          typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : 'audio/mp4';
        setRecordedMime(mime);
        const mr = new MediaRecorder(stream, { mimeType: mime });
        chunksRef.current = [];
        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
          if (
            !cancelledDraft.current &&
            (chunksRef.current.length % 15 === 0 || mr.state === 'inactive')
          )
            void backup(
              userId,
              key,
              new Blob(chunksRef.current, { type: mime }),
              Math.ceil(chunksRef.current.length / 5),
              peaksHistoryRef.current,
            ).catch(() => {});
        };
        mr.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mime });
          const url = URL.createObjectURL(blob);
          setRecordedUrl(url);
        };
        mr.start(200);
        mediaRecorderRef.current = mr;
        setMicMode('real');
      } catch {
        if (!cancelled) setMicMode('error');
      }
    }

    startCapture();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  // Recording timer
  useEffect(() => {
    if (phase !== 'recording' || micMode !== 'real') return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, micMode]);

  useEffect(() => {
    if (phase !== 'recording') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let lastTick = 0;
    const freqData = analyserRef.current ? new Uint8Array(analyserRef.current.frequencyBinCount) : null;

    const tick = (now: number) => {
      if (now - lastTick >= 65) {
        lastTick = now;
        let avgAmp = 0.25;

        if (micMode === 'real' && analyserRef.current && freqData) {
          analyserRef.current.getByteFrequencyData(freqData);
          let sum = 0;
          const nextBars: number[] = [];
          for (let i = 0; i < BAR_COUNT; i++) {
            const bin =
              freqData[
                Math.min(freqData.length - 1, Math.floor((i / BAR_COUNT) * (freqData.length * 0.7)))
              ];
            const val = Math.max(0.14, Math.min(1, (bin / 255) * 1.35));
            nextBars.push(val);
            sum += val;
          }
          avgAmp = sum / BAR_COUNT;
          setBars(nextBars);
        } else {
          avgAmp = 0;
        }

        peaksHistoryRef.current.push(Number(avgAmp.toFixed(2)));
        if (peaksHistoryRef.current.length > 64) {
          peaksHistoryRef.current = peaksHistoryRef.current.slice(-64);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, micMode]);

  const handlePauseResume = () => {
    if (phase === 'recording') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.pause();
        } catch {
          // ignore
        }
      }
      setPhase('paused');
    } else if (phase === 'paused') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
        try {
          mediaRecorderRef.current.resume();
        } catch {
          // ignore
        }
      }
      setPhase('recording');
    }
  };

  const handleStop = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setPhase('preview');
  };

  const handleTogglePreviewPlay = () => {
    if (recordedUrl && previewAudioRef.current) {
      if (previewPlaying) {
        previewAudioRef.current.pause();
        setPreviewPlaying(false);
      } else {
        previewAudioRef.current.play().catch(() => setPreviewPlaying(false));
        setPreviewPlaying(true);
      }
      return;
    }
    setPreviewPlaying((p) => !p);
  };

  const handleSubmit = () => {
    if (!recordedUrl) return;
    setPhase('submitting');
    setSubmitStageText('正在上传音频分片...');

    const durationFinal = Math.max(1, elapsedSec);
    const sampledPeaks = peaksHistoryRef.current.slice(-36);
    const asset: AudioAsset = {
      id: key,
      fileName: `语音便签_${new Date().toTimeString().slice(0, 5).replace(':', '')}.webm`,
      mimeType: recordedMime,
      durationSec: durationFinal,
      waveformPeaks: sampledPeaks,
      objectUrl: recordedUrl,
    };

    onSubmitRecording({ audio: asset });
  };

  if (micMode === 'pending') return <button onClick={onCancel}>正在请求麦克风权限 · 取消</button>;
  if (micMode === 'error') return <button onClick={onCancel}>麦克风不可用，请授权后重试 · 返回</button>;
  const containerCls =
    mode === 'sheet'
      ? 'p-5 rounded-t-2xl bg-[var(--nota-surface)] border-t border-[var(--nota-border)] shadow-xl'
      : 'p-4 rounded-xl bg-[var(--nota-surface)] border border-[var(--nota-accent)]/40 animate-nota-in';

  return (
    <div className={'studio ' + containerCls}>
      {recordedUrl && (
        <audio
          ref={previewAudioRef}
          src={recordedUrl}
          onTimeUpdate={() => {
            if (previewAudioRef.current) setPreviewSec(previewAudioRef.current.currentTime);
          }}
          onEnded={() => {
            setPreviewPlaying(false);
            setPreviewSec(0);
          }}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {phase === 'recording' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nota-danger)]">
              <span className="w-2 h-2 rounded-full bg-[var(--nota-danger)] animate-pulse" />
              <span>正在录音</span>
            </span>
          ) : phase === 'paused' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nota-warn)]">
              <Pause className="w-3.5 h-3.5" />
              <span>已暂停</span>
            </span>
          ) : phase === 'preview' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nota-accent)]">
              <Volume2 className="w-3.5 h-3.5" />
              <span>试听与确认</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nota-accent)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{submitStageText}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono-tabular text-sm font-semibold text-[var(--nota-text)]">
            {formatDuration(phase === 'preview' ? previewSec : elapsedSec)}
            {phase === 'preview' ? ` / ${formatDuration(Math.max(1, elapsedSec))}` : ''}
          </span>
          {phase !== 'submitting' && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 rounded-md text-[var(--nota-text-muted)] hover:text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)]"
              aria-label="取消录音"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Waveform Visualizer */}
      <div className="h-14 px-3 rounded-lg bg-[var(--nota-surface-sub)] border border-[var(--nota-border)] flex items-center gap-[3px] mb-3">
        {bars.map((amp, idx) => {
          const isStaticPreview = phase === 'preview' || phase === 'submitting';
          const previewRatio = elapsedSec > 0 ? previewSec / Math.max(1, elapsedSec) : 0;
          const activeBar = !isStaticPreview || idx / bars.length <= previewRatio;
          return (
            <div
              key={idx}
              className={`flex-1 rounded-full transition-[height,background-color] duration-75 ${
                phase === 'recording'
                  ? 'bg-[var(--nota-accent)]'
                  : phase === 'paused'
                    ? 'bg-[var(--nota-warn)]/70'
                    : activeBar
                      ? 'bg-[var(--nota-accent)]'
                      : 'bg-[var(--nota-border-strong)]'
              }`}
              style={{ height: `${Math.max(14, Math.round(amp * 100))}%` }}
            />
          );
        })}
      </div>

      {/* Controls */}
      {phase !== 'submitting' && (
        <div className="flex items-center justify-between gap-2">
          {phase === 'recording' || phase === 'paused' ? (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePauseResume}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-xs font-medium text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                >
                  {phase === 'recording' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>暂停</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>继续</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>放弃</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nota-text)] text-[var(--nota-bg)] text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>停止并试听</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!recordedUrl}
                  onClick={handleTogglePreviewPlay}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-xs font-medium text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                >
                  {previewPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>暂停试听</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>试听录音</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>取消</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!recordedUrl}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--nota-accent)] hover:bg-[var(--nota-accent-hover)] text-[var(--nota-accent-fg)] text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>提交并 AI 整理</span>
              </button>
            </>
          )}
        </div>
      )}

      {phase === 'submitting' && (
        <div className="flex items-center gap-2 text-xs text-[var(--nota-text-secondary)]">
          <Mic className="w-3.5 h-3.5 text-[var(--nota-accent)]" />
          <span>音频已安全保存，即将为你呈现结构化整理过程...</span>
        </div>
      )}
    </div>
  );
}
