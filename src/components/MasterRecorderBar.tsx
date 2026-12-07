import React from 'react';
import { Bell, Circle, Download, Square } from 'lucide-react';
import { RecorderDurationMinutes } from '../types/polygrid';

interface MasterRecorderBarProps {
  durationMinutes: RecorderDurationMinutes;
  isRecording: boolean;
  elapsedSec: number;
  targetSec: number;
  recordedBlob: Blob | null;
  completedNotice: boolean;
  onSelectDuration: (mins: RecorderDurationMinutes) => void;
  onToggleRecord: () => void;
  onSaveWav: () => void;
  onTestBeep: () => void;
}

const DURATIONS: RecorderDurationMinutes[] = [1, 3, 10, 20];

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MasterRecorderBar: React.FC<MasterRecorderBarProps> = ({
  durationMinutes,
  isRecording,
  elapsedSec,
  targetSec,
  recordedBlob,
  completedNotice,
  onSelectDuration,
  onToggleRecord,
  onSaveWav,
  onTestBeep,
}) => {
  const displayTarget = targetSec > 0 ? targetSec : durationMinutes * 60;
  const progressPct =
    displayTarget > 0 ? Math.min(100, (elapsedSec / displayTarget) * 100) : 0;

  return (
    <div className="flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#0B0D11] border border-[#232936]">
      <span className="text-[11px] font-mono uppercase tracking-wide text-slate-400 whitespace-nowrap">
        WAV Recorder
      </span>

      {/* Duration Segmented Buttons: 1m, 3m, 10m, 20m */}
      <div className="flex items-center p-0.5 rounded bg-[#131720] border border-[#202634]">
        {DURATIONS.map((mins) => (
          <button
            key={mins}
            type="button"
            disabled={isRecording}
            onClick={() => onSelectDuration(mins)}
            className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded transition-colors whitespace-nowrap disabled:opacity-50 ${
              durationMinutes === mins
                ? 'bg-[#222A38] text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title={`Set recording duration to ${mins} minute${mins > 1 ? 's' : ''}`}
          >
            {mins}m
          </button>
        ))}
      </div>

      {/* Record / Stop Button */}
      <button
        type="button"
        onClick={onToggleRecord}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
          isRecording
            ? 'bg-rose-600/20 border-rose-500 text-rose-300 hover:bg-rose-600/30'
            : 'bg-[#171C26] border-[#2B3344] text-slate-200 hover:border-rose-500/60 hover:text-rose-300'
        }`}
      >
        {isRecording ? (
          <>
            <Square className="w-3 h-3 fill-current text-rose-400" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <Circle className="w-3 h-3 fill-rose-500 text-rose-500" />
            <span>Record</span>
          </>
        )}
      </button>

      {/* Elapsed / Target Timer & Progress */}
      <div className="flex flex-col gap-0.5 min-w-[104px]">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className={isRecording ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
            {isRecording ? 'REC ' : ''}
            {formatClock(elapsedSec)}
          </span>
          <span className="text-slate-500">/ {formatClock(displayTarget)}</span>
        </div>
        <div className="h-1 w-full rounded bg-[#1A202C] overflow-hidden">
          <div
            className={`h-full transition-[width] duration-200 ${
              isRecording ? 'bg-rose-500' : recordedBlob ? 'bg-cyan-400' : 'bg-slate-600'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Save WAV Output Button */}
      <button
        type="button"
        disabled={!recordedBlob || isRecording}
        onClick={onSaveWav}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
          recordedBlob && !isRecording
            ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/25'
            : 'bg-[#12161E] border-[#1F2532] text-slate-500 cursor-not-allowed'
        }`}
        title={
          recordedBlob
            ? `Save stereo WAV (${formatFileSize(recordedBlob.size)})`
            : 'Record audio to enable WAV export'
        }
      >
        <Download className="w-3 h-3" />
        <span>
          Save WAV{recordedBlob ? ` (${formatFileSize(recordedBlob.size)})` : ''}
        </span>
      </button>

      {/* Completion Beep Indicator / Preview */}
      <button
        type="button"
        onClick={onTestBeep}
        title="Preview completion beep"
        className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors whitespace-nowrap ${
          completedNotice
            ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
            : 'border-[#202634] bg-[#131720] text-slate-400 hover:text-slate-200'
        }`}
      >
        <Bell className="w-3 h-3" />
        <span>{completedNotice ? 'Done · Beep' : 'Beep'}</span>
      </button>
    </div>
  );
};
