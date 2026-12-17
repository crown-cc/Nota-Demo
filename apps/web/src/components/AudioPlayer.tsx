import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';
import { AudioAsset } from '../types/nota';
import { formatDuration } from '../utils/date';

interface AudioPlayerProps {
  audio: AudioAsset;
}

export function AudioPlayer({ audio }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [duration, setDuration] = useState(audio.durationSec || 0);

  // Reset when switching notes
  useEffect(() => {
    setPlaying(false);
    setCurrentSec(0);
    setDuration(audio.durationSec || 0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [audio.id, audio.durationSec, audio.objectUrl]);

  // Real <audio> sync when objectUrl exists
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audio.objectUrl) return;

    const onTime = () => setCurrentSec(el.currentTime);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(Math.round(el.duration));
      }
    };
    const onEnd = () => {
      setPlaying(false);
      setCurrentSec(0);
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnd);
    };
  }, [audio.objectUrl]);

  const togglePlay = () => {
    if (audio.objectUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = speed;
        audioRef.current.play().catch(() => {
          setPlaying(false);
        });
        setPlaying(true);
      }
      return;
    }
  };

  const handleCycleSpeed = () => {
    const next: 1 | 1.25 | 1.5 = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * duration;
    setCurrentSec(targetSec);
    if (audio.objectUrl && audioRef.current) {
      audioRef.current.currentTime = targetSec;
    }
  };

  const peaks = audio.waveformPeaks.length > 0 ? audio.waveformPeaks : [0.3, 0.6, 0.4, 0.8, 0.5];
  const progressRatio = duration > 0 ? currentSec / duration : 0;

  return (
    <div className="p-3.5 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)]">
      {audio.objectUrl && <audio ref={audioRef} src={audio.objectUrl} preload="metadata" />}

      <div className="flex items-center justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2 min-w-0 text-xs text-[var(--nota-text-secondary)]">
          <Volume2 className="w-3.5 h-3.5 text-[var(--nota-accent)] shrink-0" />
          <span className="truncate font-medium text-[var(--nota-text)]">{audio.fileName}</span>
          {!audio.objectUrl && (
            <span className="text-[11px] text-[var(--nota-text-muted)] shrink-0">· 示例音频波形</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCycleSpeed}
          className="px-2 py-0.5 rounded border border-[var(--nota-border)] text-[11px] font-mono-tabular text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] transition-colors shrink-0"
        >
          {speed}x
        </button>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          className="w-9 h-9 rounded-full bg-[var(--nota-accent)] hover:bg-[var(--nota-accent-hover)] text-[var(--nota-accent-fg)] flex items-center justify-center transition-colors shrink-0"
          aria-label={playing ? '暂停播放' : '播放录音'}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        {/* Interactive waveform scrubber */}
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="播放进度"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(currentSec)}
          tabIndex={0}
          className="flex-1 h-9 flex items-center gap-[3px] cursor-pointer select-none"
        >
          {peaks.map((amp, i) => {
            const barRatio = i / peaks.length;
            const passed = barRatio <= progressRatio;
            const heightPct = Math.max(18, Math.round(amp * 100));
            return (
              <div
                key={i}
                className={`flex-1 rounded-full transition-colors ${
                  passed ? 'bg-[var(--nota-accent)]' : 'bg-[var(--nota-border-strong)]'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>

        <div className="text-xs font-mono-tabular text-[var(--nota-text-muted)] whitespace-nowrap shrink-0">
          {formatDuration(currentSec)} / {formatDuration(duration)}
        </div>
      </div>
    </div>
  );
}
