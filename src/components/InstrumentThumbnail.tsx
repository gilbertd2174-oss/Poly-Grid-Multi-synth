import React, { useState } from 'react';
import { VstInstrument } from '../types/polygrid';

interface InstrumentThumbnailProps {
  instrument: VstInstrument;
  className?: string;
}

export const InstrumentThumbnail: React.FC<InstrumentThumbnailProps> = ({
  instrument,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  if (instrument.imageUrl && !imgError) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#0D1016] ${className}`}>
        <img
          src={instrument.imageUrl}
          alt={instrument.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-[#0B0D11]/25 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#161B24] via-[#10131A] to-[#0B0D11] flex items-center justify-center ${className}`}
    >
      <InstrumentSvgArt artId={instrument.svgArtId} accentHex={instrument.accentHex} />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-transparent to-transparent" />
    </div>
  );
};

const InstrumentSvgArt: React.FC<{ artId: string; accentHex: string }> = ({
  artId,
  accentHex,
}) => {
  switch (artId) {
    case 'minimoog':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Walnut wood cabinet */}
          <rect x="14" y="18" width="132" height="84" rx="4" fill="#3B2314" stroke="#6B4226" strokeWidth="1.5" />
          {/* Tilted black synth panel */}
          <rect x="20" y="24" width="120" height="44" rx="2" fill="#141820" stroke="#2B3240" strokeWidth="1" />
          {/* Oscillator & filter knobs */}
          {[32, 48, 64, 84, 100, 116, 128].map((cx, i) => (
            <g key={cx}>
              <circle cx={cx} cy="38" r="5" fill="#1F2530" stroke="#94A3B8" strokeWidth="1" />
              <line x1={cx} y1="38" x2={cx + (i % 2 === 0 ? 2 : -2)} y2="34" stroke={accentHex} strokeWidth="1.4" />
              <circle cx={cx} cy="55" r="4.5" fill="#1F2530" stroke="#64748B" strokeWidth="1" />
            </g>
          ))}
          {/* Rocker switches */}
          <rect x="74" y="34" width="4" height="8" fill="#06B6D4" rx="1" />
          <rect x="74" y="51" width="4" height="8" fill="#F59E0B" rx="1" />
          {/* 3-octave keyboard */}
          <rect x="20" y="72" width="120" height="24" rx="1" fill="#E2E8F0" />
          {[28, 36, 44, 52, 60, 68, 76, 84, 92, 100, 108, 116, 124, 132].map((x) => (
            <line key={x} x1={x} y1="72" x2={x} y2="96" stroke="#94A3B8" strokeWidth="0.8" />
          ))}
          {[25, 33, 49, 57, 65, 81, 89, 105, 113, 121].map((x) => (
            <rect key={x} x={x} y="72" width="5" height="14" fill="#0F172A" rx="0.5" />
          ))}
        </svg>
      );

    case 'juno106':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="12" y="20" width="136" height="80" rx="3" fill="#1E2430" stroke="#334155" strokeWidth="1.5" />
          {/* Juno signature teal & red stripe */}
          <rect x="18" y="25" width="124" height="4" fill="#06B6D4" opacity="0.85" />
          <rect x="18" y="30" width="124" height="2" fill="#EF4444" opacity="0.85" />
          {/* Fader bank */}
          {[26, 36, 46, 56, 68, 78, 88, 98, 110, 120, 130].map((x, idx) => (
            <g key={x}>
              <line x1={x} y1="38" x2={x} y2="62" stroke="#0B0D11" strokeWidth="2.5" />
              <rect x={x - 2.5} y={40 + ((idx * 5) % 16)} width="5" height="4" fill="#E2E8F0" rx="0.5" />
            </g>
          ))}
          {/* Chorus I/II buttons */}
          <rect x="118" y="68" width="8" height="5" fill="#F59E0B" rx="1" />
          <rect x="129" y="68" width="8" height="5" fill="#06B6D4" rx="1" />
          {/* Keys */}
          <rect x="18" y="76" width="124" height="20" fill="#F1F5F9" rx="1" />
          {[27, 36, 45, 54, 63, 72, 81, 90, 99, 108, 117, 126, 135].map((x) => (
            <line key={x} x1={x} y1="76" x2={x} y2="96" stroke="#94A3B8" strokeWidth="0.7" />
          ))}
          {[24, 33, 51, 60, 69, 87, 96, 114, 123, 132].map((x) => (
            <rect key={x} x={x} y="76" width="5" height="12" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'tb303':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="20" y="18" width="120" height="84" rx="5" fill="#94A3B8" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="25" y="23" width="110" height="38" rx="2" fill="#334155" />
          {/* 6 silver knobs */}
          {[37, 55, 73, 91, 109, 125].map((cx, idx) => (
            <g key={cx}>
              <circle cx={cx} cy="40" r="6.5" fill="#1E293B" stroke="#E2E8F0" strokeWidth="1.2" />
              <line x1={cx} y1="40" x2={cx + (idx - 2)} y2="35" stroke="#F59E0B" strokeWidth="1.6" />
            </g>
          ))}
          {/* Step buttons */}
          {[30, 39, 48, 57, 66, 75, 84, 93, 102, 111, 120, 129].map((x, i) => (
            <g key={x}>
              <rect x={x - 3} y="70" width="6" height="18" rx="1" fill="#E2E8F0" stroke="#475569" strokeWidth="0.8" />
              <circle cx={x} cy="66" r="1.5" fill={i % 3 === 0 ? '#EF4444' : '#475569'} />
            </g>
          ))}
        </svg>
      );

    case 'obxa':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="12" y="20" width="136" height="80" rx="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="1" />
          {/* Pinstripes */}
          {[32, 37, 42, 47, 52].map((y) => (
            <line key={y} x1="16" y1={y} x2="144" y2={y} stroke="#0284C7" strokeWidth="0.9" opacity="0.55" />
          ))}
          {[28, 42, 56, 70, 84, 98, 112, 126].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="36" r="4.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
              <circle cx={cx} cy="52" r="4.5" fill="#1E293B" stroke="#38BDF8" strokeWidth="1" />
            </g>
          ))}
          <rect x="18" y="68" width="124" height="24" fill="#F8FAFC" rx="1" />
          {[24, 33, 51, 60, 69, 87, 96, 114, 123, 132].map((x) => (
            <rect key={x} x={x} y="68" width="5" height="14" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'jupiter8':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="10" y="20" width="140" height="80" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
          {/* Classic colorful Jupiter preset buttons */}
          {[24, 34, 44, 54].map((x, i) => (
            <rect
              key={x}
              x={x}
              y="52"
              width="7"
              height="10"
              rx="1"
              fill={['#EF4444', '#F59E0B', '#FBBF24', '#F8FAFC'][i]}
            />
          ))}
          {/* LED display */}
          <rect x="68" y="30" width="24" height="12" rx="1" fill="#090D14" stroke="#334155" />
          <text x="80" y="39" textAnchor="middle" fill="#EF4444" fontSize="8" fontFamily="monospace">88</text>
          {/* Faders & knobs */}
          {[26, 38, 50, 102, 114, 126, 138].map((x) => (
            <line key={x} x1={x} y1="28" x2={x} y2="46" stroke="#94A3B8" strokeWidth="2" />
          ))}
          <rect x="18" y="70" width="124" height="23" fill="#F1F5F9" rx="1" />
          {[25, 34, 52, 61, 70, 88, 97, 115, 124, 133].map((x) => (
            <rect key={x} x={x} y="70" width="5" height="13" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'ppg-wave':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="14" y="20" width="132" height="80" rx="3" fill="#1E3A5F" stroke="#3B82F6" strokeWidth="1.2" />
          {/* 3D Wavetable plot */}
          <rect x="26" y="28" width="76" height="36" rx="2" fill="#090D14" stroke="#38BDF8" strokeWidth="1" />
          {[0, 1, 2, 3, 4].map((row) => {
            const y0 = 36 + row * 6;
            return (
              <path
                key={row}
                d={`M 32 ${y0} L 44 ${y0 - 4} L 54 ${y0 + 3} L 68 ${y0 - 5} L 82 ${y0 + 2} L 96 ${y0 - 2}`}
                fill="none"
                stroke="#06B6D4"
                strokeWidth="1.2"
                opacity={0.4 + row * 0.15}
              />
            );
          })}
          {/* Blue encoders */}
          {[114, 130].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="37" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1" />
              <circle cx={cx} cy="54" r="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1" />
            </g>
          ))}
          <rect x="20" y="70" width="120" height="22" fill="#E2E8F0" rx="1" />
          {[28, 37, 55, 64, 73, 91, 100, 118, 127].map((x) => (
            <rect key={x} x={x} y="70" width="5" height="13" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'vector-wave':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="16" y="18" width="128" height="84" rx="4" fill="#131720" stroke="#2D3648" strokeWidth="1.5" />
          {/* Vector diamond joystick pad */}
          <polygon points="56,28 84,56 56,84 28,56" fill="#0B0D11" stroke="#06B6D4" strokeWidth="1.4" />
          <line x1="56" y1="28" x2="56" y2="84" stroke="#1E293B" strokeWidth="1" />
          <line x1="28" y1="56" x2="84" y2="56" stroke="#1E293B" strokeWidth="1" />
          <circle cx="62" cy="50" r="6" fill="#06B6D4" opacity="0.35" />
          <circle cx="62" cy="50" r="3" fill="#F59E0B" />
          {/* Vector bars & encoders */}
          {[100, 118, 134].map((x, idx) => (
            <g key={x}>
              <rect x={x - 3} y="32" width="6" height="44" rx="1" fill="#0B0D11" stroke="#334155" />
              <rect x={x - 3} y={56 - idx * 7} width="6" height={20 + idx * 7} rx="1" fill="#06B6D4" opacity="0.7" />
            </g>
          ))}
        </svg>
      );

    case 'granular':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="16" y="18" width="128" height="84" rx="4" fill="#11161F" stroke="#293245" strokeWidth="1.5" />
          <rect x="24" y="26" width="112" height="46" rx="2" fill="#080A0E" stroke="#1F2937" />
          {/* Scattered glowing grain particles */}
          {[
            [36, 48, 3], [44, 40, 2], [52, 54, 4], [60, 44, 2.5], [69, 36, 3],
            [76, 52, 3.5], [84, 45, 2], [93, 58, 3], [102, 39, 4], [112, 49, 2.5], [122, 42, 3]
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill={i % 2 === 0 ? '#06B6D4' : '#F59E0B'} opacity="0.85" />
          ))}
          <path d="M 28 50 Q 55 30 80 50 T 132 48" fill="none" stroke="#94A3B8" strokeWidth="1" opacity="0.5" />
          {[34, 58, 82, 106, 126].map((cx) => (
            <circle key={cx} cx={cx} cy="86" r="5.5" fill="#1E2430" stroke="#64748B" strokeWidth="1.2" />
          ))}
        </svg>
      );

    case 'organ-b3':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Mahogany organ console */}
          <rect x="14" y="18" width="132" height="84" rx="4" fill="#452719" stroke="#78462B" strokeWidth="1.5" />
          {/* 9 Harmonic Drawbars */}
          <rect x="26" y="24" width="108" height="28" rx="1" fill="#1E1815" />
          {[34, 45, 56, 67, 78, 89, 100, 111, 122].map((x, i) => {
            const len = 10 + ((i * 7) % 14);
            const color = i === 0 || i === 1 ? '#92400E' : i === 2 || i === 4 || i === 7 ? '#F8FAFC' : '#1E293B';
            return (
              <g key={x}>
                <rect x={x - 2} y="26" width="4" height={len} fill="#CBD5E1" />
                <rect x={x - 3.5} y={24 + len} width="7" height="5" rx="1" fill={color} stroke="#94A3B8" strokeWidth="0.5" />
              </g>
            );
          })}
          {/* Dual Waterfall Manuals */}
          <rect x="22" y="58" width="116" height="16" fill="#F8FAFC" rx="1" />
          <rect x="22" y="78" width="116" height="16" fill="#F1F5F9" rx="1" />
          {[28, 38, 56, 66, 76, 94, 104, 122, 132].map((x) => (
            <g key={x}>
              <rect x={x} y="58" width="4.5" height="9" fill="#0F172A" />
              <rect x={x} y="78" width="4.5" height="9" fill="#0F172A" />
            </g>
          ))}
        </svg>
      );

    case 'wurli':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="16" y="22" width="128" height="76" rx="6" fill="#181C24" stroke="#475569" strokeWidth="1.5" />
          {/* Speaker grille top */}
          <rect x="24" y="28" width="112" height="22" rx="2" fill="#0F131A" stroke="#2D3545" />
          {[30, 36, 42, 48].map((y) => (
            <line key={y} x1="28" y1={y} x2="132" y2={y} stroke="#334155" strokeWidth="1" />
          ))}
          {/* Dual vibrato chrome knobs */}
          <circle cx="34" cy="58" r="5" fill="#CBD5E1" stroke="#475569" />
          <circle cx="50" cy="58" r="5" fill="#CBD5E1" stroke="#475569" />
          <rect x="22" y="68" width="116" height="22" fill="#F8FAFC" rx="1" />
          {[28, 37, 55, 64, 73, 91, 100, 118, 127].map((x) => (
            <rect key={x} x={x} y="68" width="5" height="13" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'mellotron':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="16" y="18" width="128" height="84" rx="3" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
          {/* Open tape bay */}
          <rect x="24" y="24" width="112" height="36" rx="2" fill="#1E293B" />
          {/* Dual tape reels */}
          <circle cx="52" cy="42" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="52" cy="42" r="4" fill="#F59E0B" />
          <circle cx="108" cy="42" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="108" cy="42" r="4" fill="#F59E0B" />
          <line x1="52" y1="29" x2="108" y2="29" stroke="#F59E0B" strokeWidth="1.2" opacity="0.8" />
          {/* Keys */}
          <rect x="22" y="66" width="116" height="26" fill="#F8FAFC" rx="1" />
          {[28, 37, 55, 64, 73, 91, 100, 118, 127].map((x) => (
            <rect key={x} x={x} y="66" width="5" height="15" fill="#0F172A" />
          ))}
        </svg>
      );

    case 'pipe-organ':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="20" y="16" width="120" height="88" rx="3" fill="#1C1917" stroke="#57534E" strokeWidth="1.2" />
          {/* Organ Pipes ranked symmetrically */}
          {[32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120, 128].map((x, idx) => {
            const distFromCenter = Math.abs(idx - 6);
            const topY = 20 + distFromCenter * 3.5;
            const height = 74 - distFromCenter * 3.5;
            return (
              <g key={x}>
                <rect x={x - 3} y={topY} width="6" height={height} fill="url(#pipeGrad)" stroke="#78716C" strokeWidth="0.6" />
                <polygon points={`${x - 3},${topY} ${x},${topY - 4} ${x + 3},${topY}`} fill="#D6D3D1" />
              </g>
            );
          })}
          <defs>
            <linearGradient id="pipeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#A8A29E" />
              <stop offset="50%" stopColor="#F5F5F4" />
              <stop offset="100%" stopColor="#78716C" />
            </linearGradient>
          </defs>
          <rect x="22" y="88" width="116" height="12" fill="#44403C" rx="1" />
        </svg>
      );

    case 'cello':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Cello spruce body silhouette */}
          <path
            d="M 80 14 C 58 14 48 30 56 46 C 62 56 54 62 46 72 C 38 88 52 106 80 106 C 108 106 122 88 114 72 C 106 62 98 56 104 46 C 112 30 102 14 80 14 Z"
            fill="#7C2D12"
            stroke="#EA580C"
            strokeWidth="1.5"
          />
          {/* F-holes */}
          <path d="M 60 56 C 57 62 63 68 60 74" fill="none" stroke="#1C0A00" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 100 56 C 103 62 97 68 100 74" fill="none" stroke="#1C0A00" strokeWidth="2.5" strokeLinecap="round" />
          {/* Fingerboard & bridge */}
          <rect x="75" y="10" width="10" height="52" fill="#0F172A" />
          <rect x="68" y="68" width="24" height="4" fill="#FDE68A" rx="1" />
          {/* 4 Bronze Strings */}
          {[76, 78.5, 81.5, 84].map((x) => (
            <line key={x} x1={x} y1="10" x2={x} y2="96" stroke="#F59E0B" strokeWidth="0.7" />
          ))}
          {/* Bow */}
          <line x1="30" y1="62" x2="132" y2="54" stroke="#F8FAFC" strokeWidth="1.8" />
        </svg>
      );

    case 'koto':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Paulownia wood koto board */}
          <rect x="12" y="32" width="136" height="56" rx="6" fill="#5C3A21" stroke="#A16207" strokeWidth="1.5" />
          {/* 13 Silk Strings & Movable Ji Bridges */}
          {[38, 42, 46, 50, 54, 58, 62, 66, 70, 74, 78, 82].map((y, idx) => (
            <g key={y}>
              <line x1="18" y1={y} x2="142" y2={y} stroke="#E2E8F0" strokeWidth="0.75" opacity="0.85" />
              <polygon
                points={`${45 + idx * 6},${y - 3} ${48 + idx * 6},${y} ${45 + idx * 6},${y + 3}`}
                fill="#F8FAFC"
              />
            </g>
          ))}
          <rect x="20" y="34" width="4" height="52" fill="#F59E0B" rx="1" />
          <rect x="136" y="34" width="4" height="52" fill="#F59E0B" rx="1" />
        </svg>
      );

    case 'marimba':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Rosewood graduated tone bars */}
          <rect x="18" y="24" width="124" height="72" rx="3" fill="#181210" stroke="#44403C" />
          {[24, 34, 44, 54, 64, 74, 84, 94, 104, 114, 124].map((x, idx) => {
            const h = 58 - idx * 2.5;
            return (
              <rect
                key={x}
                x={x}
                y={30}
                width="8"
                height={h}
                rx="1"
                fill="#78350F"
                stroke="#D97706"
                strokeWidth="0.8"
              />
            );
          })}
          {/* Two yarn mallets */}
          <line x1="42" y1="88" x2="72" y2="54" stroke="#E2E8F0" strokeWidth="1.5" />
          <circle cx="72" cy="54" r="4.5" fill="#06B6D4" />
          <line x1="118" y1="88" x2="96" y2="48" stroke="#E2E8F0" strokeWidth="1.5" />
          <circle cx="96" cy="48" r="4.5" fill="#F59E0B" />
        </svg>
      );

    case 'sitar':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Gourd resonator + long fretted neck */}
          <circle cx="48" cy="76" r="24" fill="#9A3412" stroke="#F59E0B" strokeWidth="1.5" />
          <circle cx="48" cy="76" r="17" fill="#7C2D12" />
          <rect x="64" y="24" width="76" height="14" rx="2" transform="rotate(-24 64 31)" fill="#78350F" stroke="#D97706" />
          {/* Curved frets */}
          {[76, 86, 96, 106, 116, 126].map((x, i) => (
            <line key={x} x1={x} y1={52 - i * 4.5} x2={x + 4} y2={62 - i * 4.5} stroke="#FDE68A" strokeWidth="1.3" />
          ))}
          <line x1="42" y1="78" x2="132" y2="26" stroke="#F8FAFC" strokeWidth="0.9" />
          <line x1="46" y1="81" x2="134" y2="29" stroke="#F59E0B" strokeWidth="0.9" />
        </svg>
      );

    case 'drum-808':
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          <rect x="14" y="20" width="132" height="80" rx="3" fill="#1F242D" stroke="#475569" strokeWidth="1.5" />
          {/* Orange accent stripe */}
          <rect x="20" y="26" width="120" height="3" fill="#EA580C" />
          {/* Tone knobs */}
          {[28, 42, 56, 70, 84, 98, 112, 126].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="40" r="4.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1" />
              <circle cx={cx} cy="54" r="4.5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1" />
            </g>
          ))}
          {/* Classic 808 4-color 16 step keys */}
          {Array.from({ length: 16 }).map((_, i) => {
            const x = 20 + i * 7.6;
            const color = i < 4 ? '#EF4444' : i < 8 ? '#F97316' : i < 12 ? '#FACC15' : '#F8FAFC';
            return <rect key={i} x={x} y="70" width="6" height="18" rx="1" fill={color} />;
          })}
        </svg>
      );

    case 'tabla':
    default:
      return (
        <svg viewBox="0 0 160 120" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Bayan (larger metal bass drum) */}
          <circle cx="54" cy="60" r="27" fill="#334155" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="54" cy="60" r="20" fill="#E2E8F0" />
          <circle cx="48" cy="56" r="8.5" fill="#0F172A" />
          {/* Dayan (smaller wooden treble drum) */}
          <circle cx="110" cy="62" r="21" fill="#78350F" stroke="#D97706" strokeWidth="1.8" />
          <circle cx="110" cy="62" r="15" fill="#F8FAFC" />
          <circle cx="110" cy="62" r="6.5" fill="#0F172A" />
        </svg>
      );
  }
};
