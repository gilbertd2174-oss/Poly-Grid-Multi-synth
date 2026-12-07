import React, { useState } from 'react';
import {
  ExternalLink,
  GripVertical,
  Layers,
  Plus,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VST3_FX_PLUGINS } from '../data/fxPlugins';
import { VST3_INSTRUMENTS } from '../data/instruments';
import {
  FxPluginDef,
  FxPluginId,
  InstrumentOverrideParams,
  OpenInstrumentInstance,
  RoutedFxNode,
  RoutingTopology,
  SignalBusAssignment,
  VstInstrument,
} from '../types/polygrid';
import { InstrumentThumbnail } from './InstrumentThumbnail';
import { RotaryKnob } from './StudioControls';

interface FxSidePanelProps {
  activeInstrument: VstInstrument;
  activeInstance: OpenInstrumentInstance;
  openInstruments: OpenInstrumentInstance[];
  chain: RoutedFxNode[];
  topology: RoutingTopology;
  onUpdateInstrumentParam: (key: keyof InstrumentOverrideParams, value: number) => void;
  onFocusInstrumentInstance: (instanceId: string) => void;
  onToggleInstrumentWindow: (instanceId: string) => void;
  onToggleInstrumentMute: (instanceId: string) => void;
  onToggleInstrumentHold: (instanceId: string) => void;
  onRemoveInstrumentInstance: (instanceId: string) => void;
  onInsertFx: (pluginId: FxPluginId, bus: SignalBusAssignment) => void;
  onSelectChainNode: (instanceId: string) => void;
  onPopoutFx: (instanceId: string) => void;
  onAuditionNote: () => void;
}

export const FxSidePanel: React.FC<FxSidePanelProps> = ({
  activeInstrument,
  activeInstance,
  openInstruments,
  chain,
  topology,
  onUpdateInstrumentParam,
  onFocusInstrumentInstance,
  onToggleInstrumentWindow,
  onToggleInstrumentMute,
  onToggleInstrumentHold,
  onRemoveInstrumentInstance,
  onInsertFx,
  onSelectChainNode,
  onPopoutFx,
  onAuditionNote,
}) => {
  const [fxOrder, setFxOrder] = useState<FxPluginDef[]>(VST3_FX_PLUGINS);
  const [draggedPluginId, setDraggedPluginId] = useState<FxPluginId | null>(null);
  const [showSynthVoice, setShowSynthVoice] = useState(true);

  const handleReorderPalette = (targetId: FxPluginId) => {
    if (!draggedPluginId || draggedPluginId === targetId) return;
    setFxOrder((prev) => {
      const fromIdx = prev.findIndex((p) => p.id === draggedPluginId);
      const toIdx = prev.findIndex((p) => p.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setDraggedPluginId(null);
  };

  return (
    <aside
      id="fx-rack"
      className="w-full lg:w-[330px] xl:w-[356px] shrink-0 flex flex-col gap-4"
    >
      {/* Active Instrument & Multi-Instrument Layer Rack */}
      <div className="border border-[#1F2430] rounded-lg bg-[#101319] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#1F2430] bg-[#131720] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
              Instrument Rack ({openInstruments.filter((i) => i.armed && !i.muted).length} Active)
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleInstrumentWindow(activeInstance.instanceId)}
              title="Pop out persistent instrument window"
              className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Popout</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSynthVoice((v) => !v)}
              className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              {showSynthVoice ? 'Hide' : 'Edit'}
            </button>
          </div>
        </div>

        <div className="p-3 space-y-3">
          {/* Active Focused Instrument Header */}
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-md overflow-hidden border border-[#242B38] shrink-0">
              <InstrumentThumbnail instrument={activeInstrument} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-100 truncate">
                {activeInstrument.name}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {activeInstrument.vendor} · {activeInstrument.voicesLabel}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={onAuditionNote}
                  className="px-2.5 py-1 rounded bg-[#1B212D] hover:bg-[#232B3A] border border-[#2D3648] text-xs font-medium text-amber-400 transition-colors whitespace-nowrap"
                >
                  Audition
                </button>
                <button
                  type="button"
                  onClick={() => onToggleInstrumentHold(activeInstance.instanceId)}
                  aria-pressed={activeInstance.hold}
                  className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    activeInstance.hold
                      ? 'bg-[#FF6A00] border-amber-400 text-slate-950 font-semibold'
                      : 'bg-[#151A24] hover:bg-[#1E2533] border-[#2D3648] text-slate-300'
                  }`}
                >
                  {activeInstance.hold ? 'Hold On' : 'Hold'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleInstrumentWindow(activeInstance.instanceId)}
                  className="px-2.5 py-1 rounded bg-[#131C28] hover:bg-[#1B2738] border border-cyan-500/35 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap"
                >
                  {activeInstance.windowOpen ? 'Window Open' : 'Pop Out'}
                </button>
              </div>
            </div>
          </div>

          {/* Open Layered Instruments List (Play multiple instruments together) */}
          {openInstruments.length > 1 && (
            <div className="pt-2 border-t border-[#1C212C] space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3 text-cyan-400" />
                  <span>Simultaneous Instrument Layers</span>
                </span>
                <span className="font-mono tabular-nums">{openInstruments.length}</span>
              </div>
              <div className="space-y-1 max-h-[132px] overflow-y-auto">
                {openInstruments.map((inst) => {
                  const def = VST3_INSTRUMENTS.find((d) => d.id === inst.instrumentId);
                  if (!def) return null;
                  const isFocused = inst.instanceId === activeInstance.instanceId;
                  return (
                    <div
                      key={inst.instanceId}
                      onClick={() => onFocusInstrumentInstance(inst.instanceId)}
                      className={`flex items-center justify-between gap-2 px-2 py-1 rounded border text-xs cursor-pointer ${
                        isFocused
                          ? 'border-amber-500/60 bg-[#171B24]'
                          : 'border-[#1E2430] bg-[#0D1017] hover:border-[#2C3547]'
                      }`}
                    >
                      <span className="truncate text-slate-200 flex-1">{def.name}</span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {inst.midiChannel === 0 ? 'Omni' : `Ch ${inst.midiChannel}`}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleInstrumentHold(inst.instanceId);
                        }}
                        aria-pressed={inst.hold}
                        title={inst.hold ? 'Release Hold' : 'Hold Layer'}
                        className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold transition-colors ${
                          inst.hold
                            ? 'bg-[#FF6A00] text-slate-950 border-amber-400'
                            : 'bg-[#0B0D11] text-slate-400 border-[#262E3E] hover:text-amber-300'
                        }`}
                      >
                        H
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleInstrumentMute(inst.instanceId);
                        }}
                        className={`p-0.5 rounded ${
                          inst.muted ? 'text-rose-400' : 'text-cyan-400'
                        }`}
                        title={inst.muted ? 'Unmute layer' : 'Mute layer'}
                      >
                        {inst.muted ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleInstrumentWindow(inst.instanceId);
                        }}
                        className={`p-0.5 rounded ${
                          inst.windowOpen ? 'text-amber-400' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Open persistent popout window"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveInstrumentInstance(inst.instanceId);
                        }}
                        className="p-0.5 text-slate-500 hover:text-rose-400"
                        title="Remove layer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showSynthVoice && (
            <div className="pt-2.5 border-t border-[#1C212C] grid grid-cols-2 gap-3 justify-items-center bg-[#0D1016] rounded p-2.5 border border-[#1B202B]">
              <RotaryKnob
                midiId="rack.cutoffHz"
                label="Cutoff"
                value={activeInstance.overrides.cutoffHz}
                min={120}
                max={12000}
                step={20}
                defaultValue={activeInstrument.recipe.cutoffHz}
                unit="Hz"
                size={72}
                onChange={(v) => onUpdateInstrumentParam('cutoffHz', v)}
              />
              <RotaryKnob
                midiId="rack.resonance"
                label="Resonance"
                value={activeInstance.overrides.resonance}
                min={0.5}
                max={14}
                step={0.2}
                defaultValue={activeInstrument.recipe.resonance}
                unit="Q"
                size={72}
                onChange={(v) => onUpdateInstrumentParam('resonance', v)}
              />
              <RotaryKnob
                midiId="rack.attack"
                label="Attack"
                value={Math.round(activeInstance.overrides.attack * 1000)}
                min={2}
                max={800}
                step={5}
                defaultValue={Math.round(activeInstrument.recipe.attack * 1000)}
                unit="ms"
                size={72}
                onChange={(v) => onUpdateInstrumentParam('attack', v / 1000)}
              />
              <RotaryKnob
                midiId="rack.release"
                label="Release"
                value={Math.round(activeInstance.overrides.release * 1000)}
                min={50}
                max={2200}
                step={20}
                defaultValue={Math.round(activeInstrument.recipe.release * 1000)}
                unit="ms"
                size={72}
                onChange={(v) => onUpdateInstrumentParam('release', v / 1000)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Secondary Side Panel: 10 Drag-and-Drop VST3 FX Plugin Slots */}
      <div className="border border-[#1F2430] rounded-lg bg-[#101319] flex-1 flex flex-col overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#1F2430] bg-[#131720] flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              10 VST3 FX Plugin Slots
            </h2>
            <p className="text-[11px] text-slate-400">
              Drag into signal path or pop out windows
            </p>
          </div>
          <span className="font-mono text-xs text-cyan-400 tabular-nums">
            {chain.length} Routed
          </span>
        </div>

        <div className="p-2.5 space-y-1.5 overflow-y-auto max-h-[680px]">
          {fxOrder.map((plugin, idx) => {
            const routedInstances = chain.filter((n) => n.pluginId === plugin.id);
            const isRouted = routedInstances.length > 0;

            return (
              <div
                key={plugin.id}
                draggable
                onDragStart={(e) => {
                  setDraggedPluginId(plugin.id);
                  e.dataTransfer.setData('application/x-polygrid-fx', plugin.id);
                  e.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleReorderPalette(plugin.id);
                }}
                onClick={() => {
                  if (routedInstances[0]) {
                    onSelectChainNode(routedInstances[0].instanceId);
                  }
                }}
                className={`group rounded-md border px-2.5 py-2 transition-colors cursor-grab active:cursor-grabbing ${
                  isRouted
                    ? 'border-cyan-500/45 bg-[#121A24]'
                    : 'border-[#1E2430] bg-[#0D1017] hover:border-[#2E3749]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <GripVertical className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300 shrink-0" />
                  <span className="font-mono text-[11px] font-semibold text-amber-400 tabular-nums w-14 shrink-0">
                    {String(idx + 1).padStart(2, '0')} · {plugin.shortCode}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-100 truncate">
                      {plugin.name}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {plugin.vendor} · {plugin.category}
                      {isRouted ? ` · Active (${routedInstances.length})` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {routedInstances[0] && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPopoutFx(routedInstances[0].instanceId);
                        }}
                        title="Pop out FX plugin window"
                        className="p-1 rounded bg-[#181E29] hover:bg-[#222B3B] border border-[#293244] text-cyan-300"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInsertFx(plugin.id, 'main');
                      }}
                      title="Route to Main Bus"
                      className="flex items-center gap-0.5 px-2 py-1 rounded bg-[#181E29] hover:bg-[#222B3B] border border-[#293244] text-[11px] font-medium text-slate-200 whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 text-amber-400" />
                      <span>{topology === 'parallel-split' ? 'Main' : 'Route'}</span>
                    </button>
                    {topology === 'parallel-split' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInsertFx(plugin.id, 'parallel');
                        }}
                        title="Route to Parallel Send Bus B"
                        className="px-2 py-1 rounded bg-[#12202B] hover:bg-[#192D3C] border border-cyan-500/35 text-[11px] font-medium text-cyan-300 whitespace-nowrap"
                      >
                        +Bus B
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
