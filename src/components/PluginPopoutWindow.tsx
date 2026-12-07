import React, { useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Layers,
  Pin,
  PinOff,
  Play,
  Power,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VST3_FX_PLUGINS } from '../data/fxPlugins';
import {
  InstrumentOverrideParams,
  ModulationRoute,
  OpenFxWindowState,
  OpenInstrumentInstance,
  RoutedFxNode,
  RoutingTopology,
  VstInstrument,
} from '../types/polygrid';
import { InstrumentThumbnail } from './InstrumentThumbnail';
import { ConsoleVerticalFader, HardwareSlider, RotaryKnob } from './StudioControls';

interface InstrumentPopoutWindowProps {
  instance: OpenInstrumentInstance;
  instrument: VstInstrument;
  onBringToFront: () => void;
  onMove: (x: number, y: number) => void;
  onTogglePin: () => void;
  onToggleMinimize: () => void;
  onClose: () => void;
  onUpdateInstance: (patch: Partial<OpenInstrumentInstance>) => void;
  onUpdateParam: (key: keyof InstrumentOverrideParams, value: number) => void;
  onAudition: () => void;
}

export const InstrumentPopoutWindow: React.FC<InstrumentPopoutWindowProps> = ({
  instance,
  instrument,
  onBringToFront,
  onMove,
  onTogglePin,
  onToggleMinimize,
  onClose,
  onUpdateInstance,
  onUpdateParam,
  onAudition,
}) => {
  const dragOrigin = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onBringToFront();
    dragOrigin.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: instance.x,
      origY: instance.y,
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!dragOrigin.current) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 320, dragOrigin.current.origX + (moveEvent.clientX - dragOrigin.current.startX)));
      const ny = Math.max(56, Math.min(window.innerHeight - 80, dragOrigin.current.origY + (moveEvent.clientY - dragOrigin.current.startY)));
      onMove(nx, ny);
    };

    const onPointerUp = () => {
      dragOrigin.current = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  return (
    <div
      onMouseDown={onBringToFront}
      style={{
        left: `${instance.x}px`,
        top: `${instance.y}px`,
        zIndex: instance.zIndex,
      }}
      className="fixed w-[336px] rounded-lg border border-[#2C3547] bg-[#11151E] shadow-2xl overflow-hidden select-none"
    >
      {/* Draggable Window Title Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className="px-3 py-2 bg-[#161B26] border-b border-[#232A39] flex items-center justify-between gap-2 cursor-move"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="font-mono text-[11px] font-semibold text-amber-400 tabular-nums shrink-0">
            VST3
          </span>
          <span className="text-xs font-semibold text-slate-100 truncate">
            {instrument.name}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePin}
            title={instance.pinned ? 'Pinned open (stays open with other plugins)' : 'Unpinned'}
            className={`p-1 rounded transition-colors ${
              instance.pinned
                ? 'text-cyan-400 bg-cyan-500/10'
                : 'text-slate-500 hover:text-slate-200'
            }`}
          >
            {instance.pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleMinimize}
            title={instance.minimized ? 'Expand plugin window' : 'Collapse plugin window'}
            className="p-1 rounded text-slate-400 hover:text-white"
          >
            {instance.minimized ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close plugin window"
            className="p-1 rounded text-slate-400 hover:text-rose-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!instance.minimized && (
        <div className="p-3 space-y-3">
          {/* Instrument Identity + Layer Controls */}
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded border border-[#262E3E] overflow-hidden shrink-0">
              <InstrumentThumbnail instrument={instrument} />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-xs text-slate-400 truncate">
                {instrument.vendor} · {instrument.voicesLabel}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onUpdateInstance({ armed: !instance.armed })}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${
                    instance.armed
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                      : 'bg-[#0B0D11] border-[#252D3D] text-slate-400'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{instance.armed ? 'Armed' : 'Standby'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateInstance({ muted: !instance.muted })}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${
                    instance.muted
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                      : 'bg-[#0B0D11] border-[#252D3D] text-slate-300'
                  }`}
                >
                  {instance.muted ? (
                    <VolumeX className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                  <span>{instance.muted ? 'Muted' : 'Active'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateInstance({ hold: !instance.hold })}
                  aria-pressed={instance.hold}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${
                    instance.hold
                      ? 'bg-[#FF6A00] border-amber-400 text-slate-950 font-semibold'
                      : 'bg-[#0B0D11] border-[#252D3D] text-slate-300 hover:text-amber-300'
                  }`}
                >
                  <span>{instance.hold ? 'Hold On' : 'Hold'}</span>
                </button>
                <button
                  type="button"
                  onClick={onAudition}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#18202C] hover:bg-[#232D3E] border border-[#2D3648] text-[11px] text-cyan-300 whitespace-nowrap"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>Play</span>
                </button>
              </div>
            </div>
          </div>

          {/* Console Level Fader + Transpose & MIDI Channel Strip */}
          <div className="flex items-center gap-3 pt-2 border-t border-[#1D2330]">
            <ConsoleVerticalFader
              midiId={`inst.${instance.instanceId}.gain`}
              label="Level"
              value={instance.gain}
              min={0}
              max={1.2}
              step={0.02}
              heightClass="h-24"
              displayText={`${Math.round(instance.gain * 100)}%`}
              onChange={(v) => onUpdateInstance({ gain: v })}
            />
            <div className="flex-1 space-y-2.5">
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span className="text-slate-400">Transpose</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {instance.transpose > 0 ? `+${instance.transpose}` : instance.transpose} st
                  </span>
                </div>
                <HardwareSlider
                  midiId={`inst.${instance.instanceId}.transpose`}
                  label="Transpose"
                  min={-24}
                  max={24}
                  step={1}
                  bipolar
                  value={instance.transpose}
                  onChange={(v) => onUpdateInstance({ transpose: Math.round(v) })}
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 block mb-1">MIDI Channel</label>
                <select
                  value={instance.midiChannel}
                  onChange={(e) =>
                    onUpdateInstance({ midiChannel: parseInt(e.target.value, 10) })
                  }
                  className="w-full bg-[#0B0D11] border border-[#242B3A] rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                  aria-label="Instrument MIDI Channel"
                >
                  <option value={0}>Omni (All Channels)</option>
                  {Array.from({ length: 16 }).map((_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Channel {i + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Synth DSP Rotary Knobs (3x2 Protility Grid) */}
          <div className="grid grid-cols-3 gap-2.5 pt-2.5 border-t border-[#1D2330] justify-items-center bg-[#0C0F14] rounded p-2 border border-[#1B202B]">
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.cutoffHz`}
              label="Cutoff"
              value={instance.overrides.cutoffHz}
              min={120}
              max={12000}
              step={20}
              defaultValue={instrument.recipe.cutoffHz}
              unit="Hz"
              size={68}
              onChange={(v) => onUpdateParam('cutoffHz', v)}
            />
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.resonance`}
              label="Resonance"
              value={instance.overrides.resonance}
              min={0.5}
              max={14}
              step={0.2}
              defaultValue={instrument.recipe.resonance}
              unit="Q"
              size={68}
              onChange={(v) => onUpdateParam('resonance', v)}
            />
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.detuneCents`}
              label="Detune"
              value={instance.overrides.detuneCents}
              min={0}
              max={45}
              step={1}
              defaultValue={instrument.recipe.detuneCents}
              unit="ct"
              size={68}
              onChange={(v) => onUpdateParam('detuneCents', v)}
            />
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.subMix`}
              label="Sub Osc"
              value={Math.round(instance.overrides.subMix * 100)}
              min={0}
              max={100}
              step={2}
              defaultValue={Math.round(instrument.recipe.subMix * 100)}
              unit="%"
              size={68}
              onChange={(v) => onUpdateParam('subMix', v / 100)}
            />
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.attack`}
              label="Attack"
              value={Math.round(instance.overrides.attack * 1000)}
              min={2}
              max={800}
              step={5}
              defaultValue={Math.round(instrument.recipe.attack * 1000)}
              unit="ms"
              size={68}
              onChange={(v) => onUpdateParam('attack', v / 1000)}
            />
            <RotaryKnob
              midiId={`inst.${instance.instanceId}.release`}
              label="Release"
              value={Math.round(instance.overrides.release * 1000)}
              min={50}
              max={2200}
              step={20}
              defaultValue={Math.round(instrument.recipe.release * 1000)}
              unit="ms"
              size={68}
              onChange={(v) => onUpdateParam('release', v / 1000)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface FxPopoutWindowProps {
  winState: OpenFxWindowState;
  node: RoutedFxNode;
  topology: RoutingTopology;
  modRoutes: ModulationRoute[];
  onBringToFront: () => void;
  onMove: (x: number, y: number) => void;
  onTogglePin: () => void;
  onToggleMinimize: () => void;
  onClose: () => void;
  onToggleBypass: () => void;
  onToggleBus: () => void;
  onUpdateParam: (key: string, value: number) => void;
  onUpdateMix: (mix: number) => void;
}

export const FxPopoutWindow: React.FC<FxPopoutWindowProps> = ({
  winState,
  node,
  topology,
  modRoutes,
  onBringToFront,
  onMove,
  onTogglePin,
  onToggleMinimize,
  onClose,
  onToggleBypass,
  onToggleBus,
  onUpdateParam,
  onUpdateMix,
}) => {
  const def = VST3_FX_PLUGINS.find((p) => p.id === node.pluginId);
  const dragOrigin = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  if (!def) return null;

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onBringToFront();
    dragOrigin.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: winState.x,
      origY: winState.y,
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!dragOrigin.current) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 310, dragOrigin.current.origX + (moveEvent.clientX - dragOrigin.current.startX)));
      const ny = Math.max(56, Math.min(window.innerHeight - 80, dragOrigin.current.origY + (moveEvent.clientY - dragOrigin.current.startY)));
      onMove(nx, ny);
    };

    const onPointerUp = () => {
      dragOrigin.current = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  return (
    <div
      onMouseDown={onBringToFront}
      style={{
        left: `${winState.x}px`,
        top: `${winState.y}px`,
        zIndex: winState.zIndex,
      }}
      className="fixed w-[312px] rounded-lg border border-[#2B3548] bg-[#11151E] shadow-2xl overflow-hidden select-none"
    >
      <div
        onPointerDown={handleHeaderPointerDown}
        className="px-3 py-2 bg-[#161B26] border-b border-[#232A39] flex items-center justify-between gap-2 cursor-move"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="font-mono text-[11px] font-semibold text-cyan-400 shrink-0">
            {def.shortCode}
          </span>
          <span className="text-xs font-semibold text-slate-100 truncate">{def.name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleBypass}
            title={node.bypassed ? 'Enable FX' : 'Bypass FX'}
            className={`p-1 rounded ${
              node.bypassed ? 'text-slate-500' : 'text-cyan-400 bg-cyan-500/10'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePin}
            title={winState.pinned ? 'Pinned open' : 'Unpinned'}
            className={`p-1 rounded ${
              winState.pinned ? 'text-cyan-400 bg-cyan-500/10' : 'text-slate-500'
            }`}
          >
            {winState.pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleMinimize}
            className="p-1 rounded text-slate-400 hover:text-white"
          >
            {winState.minimized ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-rose-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!winState.minimized && (
        <div className="p-3 space-y-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {def.vendor} · {def.category}
            </span>
            {topology === 'parallel-split' && (
              <button
                type="button"
                onClick={onToggleBus}
                className="px-2 py-0.5 rounded bg-[#18202D] border border-[#2B3446] font-mono text-cyan-300"
              >
                {node.bus === 'main' ? 'Main Bus' : 'Parallel Bus B'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 justify-items-center bg-[#0C0F14] rounded p-2.5 border border-[#1B202B]">
            {def.params.map((param) => {
              const val = node.params[param.key] ?? param.defaultValue;
              const isModded = modRoutes.some(
                (r) =>
                  r.enabled &&
                  r.targetNodeId === node.instanceId &&
                  r.targetParam === param.key
              );
              const isBipolar = param.min < 0 && param.max > 0;
              return (
                <RotaryKnob
                  key={param.key}
                  midiId={`fx.${node.instanceId}.${param.key}`}
                  label={param.label}
                  value={val}
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  defaultValue={param.defaultValue}
                  unit={param.unit}
                  size={74}
                  bipolar={isBipolar}
                  modulated={isModded}
                  onChange={(v) => onUpdateParam(param.key, v)}
                />
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#1D2330]">
            <HardwareSlider
              midiId={`fx.${node.instanceId}.mix`}
              variant="chamfer"
              label="Dry / Wet Mix"
              min={0}
              max={1}
              step={0.02}
              value={node.mix}
              displayText={`${Math.round(node.mix * 100)}%`}
              onChange={onUpdateMix}
            />
          </div>
        </div>
      )}
    </div>
  );
};
