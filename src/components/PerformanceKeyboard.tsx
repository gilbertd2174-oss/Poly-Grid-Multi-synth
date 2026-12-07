import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Square } from 'lucide-react';
import { polyGridAudio } from '../audio/PolyGridAudioEngine';

interface PerformanceKeyboardProps {
  octave: number;
  bpm: number;
  sequencerRunning: boolean;
  currentStep: number;
  stepPattern: number[];
  onChangeOctave: (oct: number) => void;
  onToggleSequencer: () => void;
  onToggleStep: (stepIndex: number) => void;
  onAudioActivated: () => void;
}

const KEY_LAYOUT = [
  { offset: 0, label: 'C', keyHint: 'A', isBlack: false },
  { offset: 1, label: 'C#', keyHint: 'W', isBlack: true },
  { offset: 2, label: 'D', keyHint: 'S', isBlack: false },
  { offset: 3, label: 'D#', keyHint: 'E', isBlack: true },
  { offset: 4, label: 'E', keyHint: 'D', isBlack: false },
  { offset: 5, label: 'F', keyHint: 'F', isBlack: false },
  { offset: 6, label: 'F#', keyHint: 'T', isBlack: true },
  { offset: 7, label: 'G', keyHint: 'G', isBlack: false },
  { offset: 8, label: 'G#', keyHint: 'Y', isBlack: true },
  { offset: 9, label: 'A', keyHint: 'H', isBlack: false },
  { offset: 10, label: 'A#', keyHint: 'U', isBlack: true },
  { offset: 11, label: 'B', keyHint: 'J', isBlack: false },
  { offset: 12, label: 'C+', keyHint: 'K', isBlack: false },
  { offset: 13, label: 'C#', keyHint: 'O', isBlack: true },
  { offset: 14, label: 'D+', keyHint: 'L', isBlack: false },
  { offset: 15, label: 'D#', keyHint: 'P', isBlack: true },
  { offset: 16, label: 'E+', keyHint: ';', isBlack: false },
];

const QWERTY_MAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  ';': 16,
};

export const PerformanceKeyboard: React.FC<PerformanceKeyboardProps> = ({
  octave,
  bpm,
  sequencerRunning,
  currentStep,
  stepPattern,
  onChangeOctave,
  onToggleSequencer,
  onToggleStep,
  onAudioActivated,
}) => {
  const [pressedNotes, setPressedNotes] = useState<Set<number>>(new Set());

  const triggerNoteDown = (midi: number) => {
    onAudioActivated();
    void polyGridAudio.noteOn(midi, 0.82);
    setPressedNotes((prev) => new Set(prev).add(midi));
  };

  const triggerNoteUp = (midi: number) => {
    polyGridAudio.noteOff(midi);
    setPressedNotes((prev) => {
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  };

  useEffect(() => {
    const downNotes = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key in QWERTY_MAP && !downNotes.has(key)) {
        downNotes.add(key);
        const midi = (octave + 1) * 12 + QWERTY_MAP[key];
        triggerNoteDown(midi);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key in QWERTY_MAP) {
        downNotes.delete(key);
        const midi = (octave + 1) * 12 + QWERTY_MAP[key];
        triggerNoteUp(midi);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [octave]);

  const whiteKeys = KEY_LAYOUT.filter((k) => !k.isBlack);
  const blackKeys = KEY_LAYOUT.filter((k) => k.isBlack);

  const whiteIndexBeforeBlack = (offset: number): number => {
    return KEY_LAYOUT.slice(0, offset).filter((k) => !k.isBlack).length;
  };

  return (
    <section className="border border-[#1F2430] rounded-lg bg-[#101319] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Performance Deck &amp; 16-Step Sequencer
          </h3>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Play keys A–L or run live pattern at {bpm} BPM
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-[#0B0D11] border border-[#202634] rounded px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => onChangeOctave(Math.max(1, octave - 1))}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Octave Down"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs text-slate-200 tabular-nums px-1">
              Oct {octave}
            </span>
            <button
              type="button"
              onClick={() => onChangeOctave(Math.min(6, octave + 1))}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Octave Up"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onAudioActivated();
              onToggleSequencer();
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
              sequencerRunning
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#171C26] text-slate-200 border-[#283040] hover:border-amber-500/50'
            }`}
          >
            {sequencerRunning ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Pattern</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" />
                <span>Run Pattern</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
        {/* Playable Keyboard */}
        <div className="xl:col-span-6 relative h-[84px] select-none rounded overflow-hidden border border-[#242B38] bg-[#0B0D11]">
          <div className="flex h-full">
            {whiteKeys.map((k) => {
              const midi = (octave + 1) * 12 + k.offset;
              const active = pressedNotes.has(midi);
              return (
                <button
                  key={k.offset}
                  type="button"
                  onMouseDown={() => triggerNoteDown(midi)}
                  onMouseUp={() => triggerNoteUp(midi)}
                  onMouseLeave={() => active && triggerNoteUp(midi)}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    triggerNoteDown(midi);
                  }}
                  onTouchEnd={() => triggerNoteUp(midi)}
                  className={`flex-1 h-full border-r border-[#1F2430] last:border-r-0 flex flex-col justify-end items-center pb-1.5 transition-colors ${
                    active ? 'bg-amber-400 text-slate-950' : 'bg-[#E2E8F0] hover:bg-white text-slate-700'
                  }`}
                >
                  <span className="font-mono text-[10px] font-semibold">{k.keyHint}</span>
                </button>
              );
            })}
          </div>
          {/* Black Keys Overlay */}
          {blackKeys.map((k) => {
            const midi = (octave + 1) * 12 + k.offset;
            const active = pressedNotes.has(midi);
            const leftPct = (whiteIndexBeforeBlack(k.offset) / whiteKeys.length) * 100 - 3.2;
            return (
              <button
                key={k.offset}
                type="button"
                onMouseDown={() => triggerNoteDown(midi)}
                onMouseUp={() => triggerNoteUp(midi)}
                onMouseLeave={() => active && triggerNoteUp(midi)}
                onTouchStart={(e) => {
                  e.preventDefault();
                  triggerNoteDown(midi);
                }}
                onTouchEnd={() => triggerNoteUp(midi)}
                style={{ left: `${leftPct}%`, width: '6.4%' }}
                className={`absolute top-0 h-[52px] rounded-b border border-[#0B0D11] flex flex-col justify-end items-center pb-1 transition-colors z-10 ${
                  active ? 'bg-cyan-400 text-slate-950' : 'bg-[#151922] hover:bg-[#232A38] text-slate-400'
                }`}
              >
                <span className="font-mono text-[9px]">{k.keyHint}</span>
              </button>
            );
          })}
        </div>

        {/* 16-Step Pattern Grid */}
        <div className="xl:col-span-6 grid grid-cols-8 sm:grid-cols-16 gap-1">
          {stepPattern.map((noteOffset, idx) => {
            const isBeat = idx % 4 === 0;
            const isCurrent = sequencerRunning && currentStep === idx;
            const isActiveStep = noteOffset >= 0;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onToggleStep(idx)}
                className={`h-[84px] rounded border flex flex-col items-center justify-between py-2 transition-colors ${
                  isCurrent
                    ? 'border-amber-400 bg-amber-500/20'
                    : isActiveStep
                    ? 'border-cyan-500/50 bg-[#13202D]'
                    : isBeat
                    ? 'border-[#262E3E] bg-[#131720]'
                    : 'border-[#1B202B] bg-[#0D1016]'
                }`}
                title={`Step ${idx + 1} (${isActiveStep ? 'Active' : 'Muted'})`}
              >
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {idx + 1}
                </span>
                <div
                  className={`w-3 h-8 rounded-sm ${
                    isCurrent
                      ? 'bg-amber-400'
                      : isActiveStep
                      ? 'bg-cyan-400/80'
                      : 'bg-[#222836]'
                  }`}
                />
                <span className="font-mono text-[9px] text-slate-400">
                  {isActiveStep ? `+${noteOffset}` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
