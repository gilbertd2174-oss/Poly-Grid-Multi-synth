import React from 'react';
import { Cable, Cpu, Play, Radio, Square, Usb } from 'lucide-react';
import { MidiDeviceInfo, UsbDeviceInfo } from '../types/polygrid';
import { RotaryKnob } from './StudioControls';

export type ControllerProfileId = 'standard' | 'akai-apc-mini' | 'akai-mpd-218';
export type ControllerPadMode = 'play-notes' | 'trigger-grid';
export type AutoPlayMode = 'cycle-24' | 'arpeggio-grid' | 'layer-ensemble';
export type AutoPlayRate = '1/4' | '1/2' | '1bar' | '2bar';

interface LeftControllerSidebarProps {
  autoPlayActive: boolean;
  autoPlayMode: AutoPlayMode;
  autoPlayRate: AutoPlayRate;
  bpm: number;
  autoPlaySlotIndex: number;
  soloCount: number;
  muteCount: number;
  playableGridCount: number;
  controllerProfile: ControllerProfileId;
  padMode: ControllerPadMode;
  midiConnected: boolean;
  midiDevices: MidiDeviceInfo[];
  usbDevices: UsbDeviceInfo[];
  lastHardwareLabel: string | null;
  onToggleAutoPlay: () => void;
  onChangeAutoPlayMode: (mode: AutoPlayMode) => void;
  onChangeAutoPlayRate: (rate: AutoPlayRate) => void;
  onChangeBpm: (bpm: number) => void;
  onClearSoloMute: () => void;
  onSelectController: (profile: ControllerProfileId) => void;
  onChangePadMode: (mode: ControllerPadMode) => void;
  onConnectMidi: () => void;
  onPairUsb: () => void;
  onOpenHardwareDrawer: () => void;
}

const CONTROLLER_OPTIONS: Array<{
  id: ControllerProfileId;
  name: string;
  spec: string;
  mappingSummary: string;
}> = [
  {
    id: 'akai-apc-mini',
    name: 'Akai APC Mini',
    spec: '8×8 Grid · 9 Faders',
    mappingSummary: 'Notes 0–23 map to Grid Cubes · Faders CC 48–56 control Synth, FX & Master · LED sync out',
  },
  {
    id: 'akai-mpd-218',
    name: 'Akai MPD 218',
    spec: '16 Pads · 6 Knobs',
    mappingSummary: 'Bank A/B Notes 36–59 trigger Cubes or Notes · Knobs CC 3,9,12–15 map Cutoff, Res, ADSR & FX',
  },
  {
    id: 'standard',
    name: 'Generic MIDI / USB',
    spec: 'Ch 1–16 · Omni',
    mappingSummary: 'Standard Chromatic MIDI input + CC74 Cutoff, CC71 Res, CC7 Master & Pitch Bend',
  },
];

export const LeftControllerSidebar: React.FC<LeftControllerSidebarProps> = ({
  autoPlayActive,
  autoPlayMode,
  autoPlayRate,
  bpm,
  autoPlaySlotIndex,
  soloCount,
  muteCount,
  playableGridCount,
  controllerProfile,
  padMode,
  midiConnected,
  midiDevices,
  usbDevices,
  lastHardwareLabel,
  onToggleAutoPlay,
  onChangeAutoPlayMode,
  onChangeAutoPlayRate,
  onChangeBpm,
  onClearSoloMute,
  onSelectController,
  onChangePadMode,
  onConnectMidi,
  onPairUsb,
  onOpenHardwareDrawer,
}) => {
  const midiInputs = midiDevices.filter((d) => d.type === 'input');
  const detectedAkai = midiInputs.find(
    (d) =>
      d.name.toLowerCase().includes('apc') ||
      d.name.toLowerCase().includes('mpd') ||
      d.name.toLowerCase().includes('akai')
  );

  return (
    <aside className="w-full lg:w-[248px] shrink-0 flex flex-col gap-4">
      {/* Automatic Grid Player */}
      <section className="border border-[#1F2430] rounded-lg bg-[#101319] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#1F2430] bg-[#131720] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
              Grid Auto-Play
            </h2>
          </div>
          {autoPlayActive && (
            <span className="font-mono text-[11px] text-amber-400 tabular-nums shrink-0">
              #{String(autoPlaySlotIndex).padStart(2, '0')}
            </span>
          )}
        </div>

        <div className="p-3 space-y-3">
          <button
            type="button"
            onClick={onToggleAutoPlay}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md border text-xs font-semibold transition-colors ${
              autoPlayActive
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#171C26] text-slate-100 border-[#2A3344] hover:border-amber-500/60'
            }`}
          >
            {autoPlayActive ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Grid Auto-Play</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Auto-Play Grids</span>
              </>
            )}
          </button>

          <div className="space-y-1.5">
            <label htmlFor="autoplay-mode" className="text-[11px] text-slate-400 block">
              Playback Mode
            </label>
            <select
              id="autoplay-mode"
              value={autoPlayMode}
              onChange={(e) => onChangeAutoPlayMode(e.target.value as AutoPlayMode)}
              className="w-full bg-[#0B0D11] border border-[#232936] rounded px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="cycle-24">Cycle All 24 Cubes</option>
              <option value="arpeggio-grid">Harmonic Grid Arp</option>
              <option value="layer-ensemble">Armed Layer Ensemble</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400 block">Step Interval</span>
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded bg-[#0B0D11] border border-[#202634]">
              {(['1/4', '1/2', '1bar', '2bar'] as AutoPlayRate[]).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onChangeAutoPlayRate(rate)}
                  className={`py-1 text-[11px] font-mono rounded transition-colors ${
                    autoPlayRate === rate
                      ? 'bg-[#1F2635] text-amber-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rate}
                </button>
              ))}
            </div>
          </div>

          {/* Tempo Rotary Knob */}
          <div className="pt-1 flex flex-col items-center rounded bg-[#0B0D11] border border-[#1E2430] py-2.5">
            <RotaryKnob
              midiId="transport.tempo"
              label="Tempo"
              value={bpm}
              min={40}
              max={220}
              step={1}
              defaultValue={118}
              unit="BPM"
              size={84}
              onChange={onChangeBpm}
            />
          </div>

          {/* Solo / Mute Grid Pool Status */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1B212D] text-[11px]">
            <span className="font-mono text-slate-400 tabular-nums">
              Pool {playableGridCount}/24
              {soloCount > 0 ? ` · ${soloCount}S` : ''}
              {muteCount > 0 ? ` · ${muteCount}M` : ''}
            </span>
            {(soloCount > 0 || muteCount > 0) && (
              <button
                type="button"
                onClick={onClearSoloMute}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
              >
                Clear S/M
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Akai APC Mini & Akai MPD 218 Controller Selector */}
      <section className="border border-[#1F2430] rounded-lg bg-[#101319] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#1F2430] bg-[#131720] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
              Hardware Controller
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenHardwareDrawer}
            className="text-[11px] text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
          >
            Ports
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          <div className="space-y-1.5" role="radiogroup" aria-label="Hardware Controller Profile">
            {CONTROLLER_OPTIONS.map((opt) => {
              const selected = controllerProfile === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onSelectController(opt.id)}
                  className={`w-full text-left rounded-md border p-2.5 transition-colors ${
                    selected
                      ? 'border-cyan-500/70 bg-[#121D29]'
                      : 'border-[#1E2430] bg-[#0D1017] hover:border-[#2E3749]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        selected ? 'text-cyan-300' : 'text-slate-200'
                      }`}
                    >
                      {opt.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {opt.spec}
                    </span>
                  </div>
                  {selected && (
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                      {opt.mappingSummary}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Pad Behavior Toggle for Akai Controllers */}
          {controllerProfile !== 'standard' && (
            <div className="pt-1 space-y-1">
              <span className="text-[11px] text-slate-400 block">Pad Action</span>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#0B0D11] border border-[#202634]">
                <button
                  type="button"
                  onClick={() => onChangePadMode('trigger-grid')}
                  className={`py-1 px-1.5 text-[11px] rounded transition-colors ${
                    padMode === 'trigger-grid'
                      ? 'bg-[#1D2534] text-amber-400 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Trigger Cubes
                </button>
                <button
                  type="button"
                  onClick={() => onChangePadMode('play-notes')}
                  className={`py-1 px-1.5 text-[11px] rounded transition-colors ${
                    padMode === 'play-notes'
                      ? 'bg-[#1D2534] text-cyan-300 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Play Notes
                </button>
              </div>
            </div>
          )}

          {/* Direct Connect MIDI + USB Actions */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={onConnectMidi}
              className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                midiConnected
                  ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                  : 'border-[#273042] bg-[#161B25] text-slate-200 hover:border-cyan-500/50'
              }`}
            >
              <Cable className="w-3 h-3" />
              <span>{midiConnected ? 'MIDI Linked' : 'Connect MIDI'}</span>
            </button>
            <button
              type="button"
              onClick={onPairUsb}
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-[#273042] bg-[#161B25] hover:border-amber-500/50 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <Usb className="w-3 h-3 text-amber-400" />
              <span>Pair USB</span>
            </button>
          </div>

          <div className="rounded border border-[#1B212C] bg-[#0B0D11] px-2.5 py-2 text-[11px] text-slate-400 space-y-1">
            <div className="flex justify-between font-mono tabular-nums">
              <span>MIDI Inputs</span>
              <span className="text-slate-200">{midiInputs.length}</span>
            </div>
            <div className="flex justify-between font-mono tabular-nums">
              <span>USB Devices</span>
              <span className="text-slate-200">{usbDevices.length}</span>
            </div>
            {detectedAkai && (
              <div className="text-cyan-300 truncate pt-0.5">
                Detected: {detectedAkai.name}
              </div>
            )}
            {lastHardwareLabel && (
              <div className="text-amber-400 font-mono truncate pt-0.5">
                {lastHardwareLabel}
              </div>
            )}
          </div>
        </div>
      </section>
    </aside>
  );
};
