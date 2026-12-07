import React, { useEffect, useId, useRef } from 'react';
import { useMidiLearn } from '../context/MidiLearnContext';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  size?: number;
  bipolar?: boolean;
  modulated?: boolean;
  powerLit?: boolean;
  midiId?: string;
  onChange: (value: number) => void;
}

function snapToStep(val: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  const snapped = Math.round((clamped - min) / step) * step + min;
  return Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
}

function formatDisplayValue(val: number, step: number): string {
  if (Math.abs(val) >= 1000) return `${Math.round(val)}`;
  if (step >= 1) return `${Math.round(val)}`;
  if (step >= 0.1) return val.toFixed(1);
  return val.toFixed(2);
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
  const sweep = endAngle >= startAngle ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  unit = '',
  size = 76,
  bipolar = false,
  modulated = false,
  powerLit = true,
  midiId,
  onChange,
}) => {
  const uid = useId().replace(/:/g, '');
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const midiLearn = useMidiLearn();
  const effectiveMidiId =
    midiId ?? `knob:${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${uid}`;

  useEffect(() => {
    if (!midiLearn) return;
    return midiLearn.registerControl({
      id: effectiveMidiId,
      label,
      min,
      max,
      step,
      onChange,
    });
  }, [midiLearn, effectiveMidiId, label, min, max, step, onChange]);

  const midiMapping = midiLearn?.mappings[effectiveMidiId];
  const isLearning = midiLearn?.learningTarget?.id === effectiveMidiId;

  const norm = max === min ? 0 : (value - min) / (max - min);
  const clampedNorm = Math.max(0, Math.min(1, norm));
  const minAngle = -135;
  const maxAngle = 135;
  const currentAngle = minAngle + clampedNorm * (maxAngle - minAngle);

  const cx = 50;
  const cy = 50;
  const arcRadius = 40;
  const dotPos = polarToCartesian(cx, cy, 24, currentAngle);

  const ticks = Array.from({ length: 11 }).map((_, idx) => {
    const a = minAngle + (idx / 10) * (maxAngle - minAngle);
    return polarToCartesian(cx, cy, 46.5, a);
  });

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: value };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 520 : 160;
    const deltaNorm = dy / sensitivity;
    const raw = dragRef.current.startVal + deltaNorm * (max - min);
    onChange(snapToStep(raw, min, max, step));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const inc = Math.max(step, (max - min) / 40);
    onChange(snapToStep(value + dir * inc, min, max, step));
  };

  const handleDoubleClick = () => {
    if (typeof defaultValue === 'number') {
      onChange(snapToStep(defaultValue, min, max, step));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const inc = Math.max(step, (max - min) / 30);
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(snapToStep(value + inc, min, max, step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(snapToStep(value - inc, min, max, step));
    }
  };

  const arcStart = bipolar ? 0 : minAngle;
  const showValueArc = Math.abs(currentAngle - arcStart) > 1.5;
  const arcColor = modulated ? '#22D3EE' : '#FF6A00';

  return (
    <div className="flex flex-col items-center select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          if (e.button === 2) return;
          handlePointerDown(e);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) =>
          midiLearn?.openContextMenu(e, {
            id: effectiveMidiId,
            label,
            onReset:
              typeof defaultValue === 'number'
                ? () => onChange(snapToStep(defaultValue, min, max, step))
                : undefined,
          })
        }
        style={{ width: size, height: size }}
        className={`relative cursor-ns-resize focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 rounded-full transition-shadow ${
          isLearning
            ? 'ring-2 ring-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.45)]'
            : midiMapping
            ? 'ring-1 ring-amber-500/45'
            : ''
        }`}
        title={`${label}: ${formatDisplayValue(value, step)} ${unit}${
          midiMapping ? ` · MIDI CC ${midiMapping.cc}` : ''
        } (Drag vertically, right-click for MIDI Learn)`}
      >
        <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
          <defs>
            <radialGradient id={`knobCap-${uid}`} cx="50%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#262930" />
              <stop offset="70%" stopColor="#16181D" />
              <stop offset="100%" stopColor="#0E1013" />
            </radialGradient>
            <linearGradient id={`knobBevel-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B404A" />
              <stop offset="100%" stopColor="#0B0C0E" />
            </linearGradient>
          </defs>

          {ticks.map((pt, i) => (
            <circle key={i} cx={pt.x} cy={pt.y} r="1.25" fill="#525866" />
          ))}

          <path
            d={describeArc(cx, cy, arcRadius, minAngle, maxAngle)}
            fill="none"
            stroke="#2B303A"
            strokeWidth="4.2"
            strokeLinecap="round"
          />

          {showValueArc && (
            <path
              d={describeArc(
                cx,
                cy,
                arcRadius,
                Math.min(arcStart, currentAngle),
                Math.max(arcStart, currentAngle)
              )}
              fill="none"
              stroke={arcColor}
              strokeWidth="4.4"
              strokeLinecap="round"
            />
          )}

          <circle
            cx={cx}
            cy={cy}
            r="34"
            fill="#0A0B0E"
            stroke={`url(#knobBevel-${uid})`}
            strokeWidth="2"
          />

          <circle
            cx={cx}
            cy={cy}
            r="30.5"
            fill={`url(#knobCap-${uid})`}
            stroke="#1E222A"
            strokeWidth="1"
          />

          <circle cx={dotPos.x} cy={dotPos.y} r="2.6" fill={arcColor} />
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="font-mono text-[13px] font-semibold text-slate-100 tabular-nums tracking-tight">
            {formatDisplayValue(value, step)}
          </span>
          {unit && (
            <span className="font-mono text-[9px] text-slate-400 mt-0.5">
              {unit}
            </span>
          )}
        </div>
      </div>

      <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-300">
        {powerLit && (
          <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
            <path
              d="M3.5 2.6A4.2 4.2 0 1 0 8.5 2.6"
              fill="none"
              stroke={modulated ? '#22D3EE' : '#FF6A00'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="6"
              y1="1.3"
              x2="6"
              y2="5.5"
              stroke={modulated ? '#22D3EE' : '#FF6A00'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        )}
        <span className="truncate max-w-[92px]">{label}</span>
        {(isLearning || midiMapping) && (
          <span
            className={`font-mono text-[9px] tabular-nums ${
              isLearning ? 'text-cyan-300 font-semibold' : 'text-amber-400'
            }`}
          >
            {isLearning ? 'LEARN' : `CC${midiMapping?.cc}`}
          </span>
        )}
      </div>
    </div>
  );
};

interface HardwareSliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  variant?: 'groove' | 'chamfer';
  bipolar?: boolean;
  className?: string;
  displayText?: string;
  midiId?: string;
  onChange: (value: number) => void;
}

export const HardwareSlider: React.FC<HardwareSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  variant = 'groove',
  bipolar = false,
  className = '',
  displayText,
  midiId,
  onChange,
}) => {
  const uid = useId().replace(/:/g, '');
  const trackRef = useRef<HTMLDivElement | null>(null);
  const midiLearn = useMidiLearn();
  const effectiveLabel = label || 'Slider';
  const effectiveMidiId =
    midiId ??
    `slider:${effectiveLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${uid}`;

  useEffect(() => {
    if (!midiLearn) return;
    return midiLearn.registerControl({
      id: effectiveMidiId,
      label: effectiveLabel,
      min,
      max,
      step,
      onChange,
    });
  }, [midiLearn, effectiveMidiId, effectiveLabel, min, max, step, onChange]);

  const midiMapping = midiLearn?.mappings[effectiveMidiId];
  const isLearning = midiLearn?.learningTarget?.id === effectiveMidiId;

  const norm = max === min ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)));

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onChange(snapToStep(min + pct * (max - min), min, max, step));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.buttons !== 1) return;
    updateFromClientX(e.clientX);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    midiLearn?.openContextMenu(e, {
      id: effectiveMidiId,
      label: effectiveLabel,
    });
  };

  if (variant === 'chamfer') {
    const formatted =
      displayText ?? `${formatDisplayValue(value, step)}${unit ? ` ${unit}` : ''}`;
    return (
      <div
        onContextMenu={handleContextMenu}
        className={`flex flex-col gap-1 select-none ${className}`}
        title={
          midiMapping
            ? `${effectiveLabel} · MIDI CC ${midiMapping.cc} (Right-click for MIDI Learn)`
            : `${effectiveLabel} (Right-click for MIDI Learn)`
        }
      >
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={effectiveLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          style={{
            clipPath: 'polygon(0 0, 100% 0, calc(100% - 7px) 100%, 7px 100%)',
          }}
          className={`relative h-7 bg-[#15181E] border cursor-ew-resize overflow-hidden flex items-center justify-center ${
            isLearning
              ? 'border-cyan-400 ring-1 ring-cyan-400'
              : midiMapping
              ? 'border-amber-500/70'
              : 'border-[#343A46]'
          }`}
        >
          <div
            className="absolute inset-y-0 left-0 bg-[#FF6A00] transition-[width] duration-75"
            style={{ width: `${norm * 100}%` }}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-white/10" />
          <span className="relative z-10 font-mono text-[11px] font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] tabular-nums">
            {formatted}
            {isLearning ? ' · LEARN' : midiMapping ? ` · CC${midiMapping.cc}` : ''}
          </span>
        </div>
        {label && (
          <div className="flex items-center justify-center gap-1 text-[11px] text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF6A00]" />
            <span>{label}</span>
          </div>
        )}
      </div>
    );
  }

  // Horizontal console fader with machined brushed-aluminum concave cap & deep slot groove
  const fillLeft = bipolar ? Math.min(50, norm * 100) : 0;
  const fillWidth = bipolar ? Math.abs(norm * 100 - 50) : norm * 100;

  return (
    <div
      onContextMenu={handleContextMenu}
      title={
        midiMapping
          ? `${effectiveLabel} · MIDI CC ${midiMapping.cc} (Right-click for MIDI Learn)`
          : `${effectiveLabel} (Right-click for MIDI Learn)`
      }
      className={`flex items-center gap-2.5 select-none rounded px-1 ${
        isLearning
          ? 'ring-1 ring-cyan-400 bg-cyan-500/10'
          : midiMapping
          ? 'ring-1 ring-amber-500/35'
          : ''
      } ${className}`}
    >
      {label && (
        <span className="text-xs font-medium text-slate-200 whitespace-nowrap shrink-0">
          {label}
        </span>
      )}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={effectiveLabel}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative flex-1 min-w-[76px] h-7 flex items-center cursor-ew-resize"
      >
        {/* Subtle calibration dots along top & bottom of console slot */}
        <div className="pointer-events-none absolute inset-x-1 top-0.5 flex justify-between px-1">
          {[0, 1, 2, 3, 4].map((d) => (
            <span key={d} className="w-[2px] h-[2px] rounded-full bg-slate-600/80" />
          ))}
        </div>

        {/* Deep black machined console slot */}
        <div className="w-full h-[5px] rounded-[1px] bg-[#040507] border border-[#282D37] relative overflow-hidden shadow-inner">
          <div
            className="absolute inset-y-0 bg-[#FF6A00]/70"
            style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
          />
        </div>

        {/* Concave Brushed Aluminum Fader Cap (Horizontal orientation) */}
        <div
          style={{
            left: `calc(${norm * 100}% - 12px)`,
            background:
              'linear-gradient(90deg, #9CA3AF 0%, #6B7280 28%, #374151 50%, #6B7280 72%, #A3AAB5 100%)',
          }}
          className="absolute w-[24px] h-[18px] rounded-[2px] border border-[#1E222A] shadow-[0_3px_8px_rgba(0,0,0,0.85)] pointer-events-none flex items-center justify-center overflow-hidden"
        >
          {/* Fine vertical milled grip lines */}
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 1px, rgba(255,255,255,0.22) 1px, rgba(255,255,255,0.22) 2px)',
            }}
          />
          {/* Crisp center index line */}
          <div className="relative z-10 w-[1.5px] h-full bg-[#090B0E]/80" />
        </div>
      </div>
      {(displayText || unit) && (
        <span className="font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap shrink-0 min-w-[38px] text-right">
          {displayText ?? `${formatDisplayValue(value, step)}${unit ? ` ${unit}` : ''}`}
        </span>
      )}
      {(isLearning || midiMapping) && (
        <span
          className={`font-mono text-[9px] tabular-nums shrink-0 ${
            isLearning ? 'text-cyan-300 font-semibold' : 'text-amber-400'
          }`}
        >
          {isLearning ? 'LEARN' : `CC${midiMapping?.cc}`}
        </span>
      )}
    </div>
  );
};

interface ConsoleVerticalFaderProps {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  peakDb?: number;
  heightClass?: string;
  displayText?: string;
  midiId?: string;
  onChange: (value: number) => void;
}

export const ConsoleVerticalFader: React.FC<ConsoleVerticalFaderProps> = ({
  label = 'Fader',
  value,
  min = 0,
  max = 1.2,
  step = 0.02,
  peakDb,
  heightClass = 'h-32',
  displayText,
  midiId,
  onChange,
}) => {
  const uid = useId().replace(/:/g, '');
  const trackRef = useRef<HTMLDivElement | null>(null);
  const midiLearn = useMidiLearn();
  const effectiveMidiId =
    midiId ?? `fader:${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${uid}`;

  useEffect(() => {
    if (!midiLearn) return;
    return midiLearn.registerControl({
      id: effectiveMidiId,
      label,
      min,
      max,
      step,
      onChange,
    });
  }, [midiLearn, effectiveMidiId, label, min, max, step, onChange]);

  const midiMapping = midiLearn?.mappings[effectiveMidiId];
  const isLearning = midiLearn?.learningTarget?.id === effectiveMidiId;

  const norm = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const dbVal = value > 0.001 ? 20 * Math.log10(value) : -60;

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    onChange(snapToStep(min + pct * (max - min), min, max, step));
  };

  const totalSegments = 14;
  const meterNorm =
    typeof peakDb === 'number' ? Math.max(0, Math.min(1, (peakDb + 60) / 60)) : 0;
  const litSegments = Math.round(meterNorm * totalSegments);

  return (
    <div
      onContextMenu={(e) =>
        midiLearn?.openContextMenu(e, {
          id: effectiveMidiId,
          label,
        })
      }
      title={
        midiMapping
          ? `${label} · MIDI CC ${midiMapping.cc} (Right-click for MIDI Learn)`
          : `${label} (Right-click for MIDI Learn)`
      }
      className={`flex flex-col items-center gap-1.5 select-none rounded p-1 ${
        isLearning
          ? 'ring-1 ring-cyan-400 bg-cyan-500/10'
          : midiMapping
          ? 'ring-1 ring-amber-500/40'
          : ''
      }`}
    >
      <div className="font-mono text-[10px] text-slate-300 tabular-nums">
        {displayText ?? (dbVal <= -59 ? '-∞ dB' : `${dbVal.toFixed(1)} dB`)}
      </div>

      <div className="flex items-center gap-1.5">
        {/* Calibration scale marks left of slot */}
        <div
          className={`${heightClass} flex flex-col justify-between py-1 text-[9px] font-mono text-slate-500 items-end pr-0.5`}
        >
          <span>0</span>
          <span>·</span>
          <span>C</span>
          <span>·</span>
          <span>-∞</span>
        </div>

        {/* Console Vertical Fader Track + Brushed Aluminum Concave Cap */}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          onPointerDown={(e) => {
            if (e.button === 2) return;
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateFromClientY(e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons !== 1) return;
            updateFromClientY(e.clientY);
          }}
          className={`relative ${heightClass} w-8 flex justify-center cursor-ns-resize`}
        >
          {/* Side tick dots */}
          <div className="pointer-events-none absolute inset-y-1 left-0.5 flex flex-col justify-between">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span key={i} className="w-[2px] h-[2px] rounded-full bg-slate-600/80" />
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-1 right-0.5 flex flex-col justify-between">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span key={i} className="w-[2px] h-[2px] rounded-full bg-slate-600/80" />
            ))}
          </div>

          {/* Deep vertical black console slot */}
          <div className="w-[4px] h-full rounded-[1px] bg-[#040507] border border-[#242934] shadow-inner" />

          {/* Machined Brushed Aluminum Concave Fader Cap (Vertical orientation, matching photo) */}
          <div
            style={{
              bottom: `calc(${norm * 100}% - 15px)`,
              background:
                'linear-gradient(180deg, #B4BAC4 0%, #6D7480 28%, #3B4049 50%, #717885 72%, #A6ACB6 100%)',
            }}
            className="absolute w-[22px] h-[30px] rounded-[2px] border border-[#1B1F27] shadow-[0_6px_12px_rgba(0,0,0,0.85)] pointer-events-none flex flex-col items-center justify-center overflow-hidden"
          >
            {/* Fine horizontal milled grip ridges */}
            <div
              className="absolute inset-0 opacity-50"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(180deg, rgba(0,0,0,0.5) 0px, rgba(0,0,0,0.5) 1px, rgba(255,255,255,0.22) 1px, rgba(255,255,255,0.22) 2px)',
              }}
            />
            {/* Concave center dark groove */}
            <div className="relative z-10 w-full h-[2px] bg-[#111419]/85" />
            {/* Tiny bottom recessed hex screw dot */}
            <div className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#161920] border border-slate-500/40" />
          </div>
        </div>

        {/* Optional segmented orange LED meter bar */}
        {typeof peakDb === 'number' && (
          <div
            className={`w-2.5 ${heightClass} rounded-sm bg-[#090B0E] border border-[#1E232C] p-0.5 flex flex-col justify-between`}
          >
            {Array.from({ length: totalSegments }).map((_, idx) => {
              const segIndex = totalSegments - 1 - idx;
              const lit = segIndex < litSegments;
              return (
                <div
                  key={idx}
                  className={`h-[3px] w-full rounded-[1px] ${
                    lit
                      ? segIndex >= totalSegments - 2
                        ? 'bg-rose-500'
                        : 'bg-[#FF6A00]'
                      : 'bg-[#1A1E26]'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <span className="text-[11px] font-medium text-slate-300 truncate max-w-[64px]">
          {label}
        </span>
        {(isLearning || midiMapping) && (
          <span
            className={`font-mono text-[9px] tabular-nums ${
              isLearning ? 'text-cyan-300 font-semibold' : 'text-amber-400'
            }`}
          >
            {isLearning ? 'LRN' : `CC${midiMapping?.cc}`}
          </span>
        )}
      </div>
    </div>
  );
};
