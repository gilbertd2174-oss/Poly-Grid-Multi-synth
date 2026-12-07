import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  GitBranch,
  Plus,
  Power,
  Sliders,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import { VST3_FX_PLUGINS } from '../data/fxPlugins';
import {
  FxPluginId,
  ModulationRoute,
  ModulationSourceId,
  ModulationSourceState,
  RoutedFxNode,
  RoutingTopology,
  SignalBusAssignment,
  VstInstrument,
} from '../types/polygrid';
import { ConsoleVerticalFader, HardwareSlider, RotaryKnob } from './StudioControls';

interface ModularSignalRouterProps {
  activeInstrument: VstInstrument;
  chain: RoutedFxNode[];
  topology: RoutingTopology;
  parallelBusMix: number;
  selectedNodeId: string | null;
  modSources: Record<ModulationSourceId, ModulationSourceState>;
  modRoutes: ModulationRoute[];
  modValues: Record<ModulationSourceId, number>;
  audioActive: boolean;
  onSelectNode: (instanceId: string | null) => void;
  onSetTopology: (t: RoutingTopology) => void;
  onSetParallelMix: (mix: number) => void;
  onInsertFx: (pluginId: FxPluginId, bus: SignalBusAssignment, index?: number) => void;
  onReorderFx: (fromInstanceId: string, toIndex: number, targetBus?: SignalBusAssignment) => void;
  onRemoveFx: (instanceId: string) => void;
  onToggleBypass: (instanceId: string) => void;
  onToggleBus: (instanceId: string) => void;
  onUpdateFxParam: (instanceId: string, key: string, value: number) => void;
  onUpdateFxMix: (instanceId: string, mix: number) => void;
  onPopoutFx: (instanceId: string) => void;
  onUpdateModSource: (id: ModulationSourceId, patch: Partial<ModulationSourceState>) => void;
  onAddModRoute: (route: Omit<ModulationRoute, 'id'>) => void;
  onUpdateModRoute: (id: string, patch: Partial<ModulationRoute>) => void;
  onRemoveModRoute: (id: string) => void;
}

export const ModularSignalRouter: React.FC<ModularSignalRouterProps> = ({
  activeInstrument,
  chain,
  topology,
  parallelBusMix,
  selectedNodeId,
  modSources,
  modRoutes,
  modValues,
  audioActive,
  onSelectNode,
  onSetTopology,
  onSetParallelMix,
  onInsertFx,
  onReorderFx,
  onRemoveFx,
  onToggleBypass,
  onToggleBus,
  onUpdateFxParam,
  onUpdateFxMix,
  onPopoutFx,
  onUpdateModSource,
  onAddModRoute,
  onUpdateModRoute,
  onRemoveModRoute,
}) => {
  const [dragOverZone, setDragOverZone] = useState<'main' | 'parallel' | string | null>(null);
  const [showModMatrix, setShowModMatrix] = useState(true);
  const [newModSource, setNewModSource] = useState<ModulationSourceId>('lfo1');
  const [newModTarget, setNewModTarget] = useState<string>('instrument::cutoffHz');

  const mainNodes =
    topology === 'series' ? chain : chain.filter((n) => n.bus === 'main');
  const parallelNodes =
    topology === 'parallel-split' ? chain.filter((n) => n.bus === 'parallel') : [];

  const selectedNode = chain.find((n) => n.instanceId === selectedNodeId) ?? chain[0] ?? null;
  const selectedPluginDef = selectedNode
    ? VST3_FX_PLUGINS.find((p) => p.id === selectedNode.pluginId)
    : null;

  const handleDropOnBus = (e: React.DragEvent, bus: SignalBusAssignment) => {
    e.preventDefault();
    setDragOverZone(null);
    const pluginId = e.dataTransfer.getData('application/x-polygrid-fx') as FxPluginId;
    const draggedInstanceId = e.dataTransfer.getData('application/x-polygrid-node');
    if (pluginId) {
      onInsertFx(pluginId, bus);
    } else if (draggedInstanceId) {
      onReorderFx(draggedInstanceId, chain.length, bus);
    }
  };

  const handleDropOnNode = (e: React.DragEvent, targetNode: RoutedFxNode) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverZone(null);
    const pluginId = e.dataTransfer.getData('application/x-polygrid-fx') as FxPluginId;
    const draggedInstanceId = e.dataTransfer.getData('application/x-polygrid-node');
    const targetIdx = chain.findIndex((n) => n.instanceId === targetNode.instanceId);
    if (pluginId) {
      onInsertFx(pluginId, targetNode.bus, targetIdx);
    } else if (draggedInstanceId && draggedInstanceId !== targetNode.instanceId) {
      onReorderFx(draggedInstanceId, targetIdx, targetNode.bus);
    }
  };

  // Build available modulation targets across Instrument + Routed FX
  const availableModTargets: Array<{ value: string; label: string }> = [
    { value: 'instrument::cutoffHz', label: `${activeInstrument.name} · Filter Cutoff` },
    { value: 'instrument::detuneCents', label: `${activeInstrument.name} · Osc Detune` },
  ];
  chain.forEach((node, idx) => {
    const def = VST3_FX_PLUGINS.find((p) => p.id === node.pluginId);
    if (!def) return;
    def.params.forEach((p) => {
      if (['cutoff', 'centerHz', 'damping', 'timeMs', 'rate', 'drive', 'width', 'feedback'].includes(p.key)) {
        availableModTargets.push({
          value: `${node.instanceId}::${p.key}`,
          label: `${idx + 1}. ${def.shortCode} · ${p.label}`,
        });
      }
    });
  });

  const handleCreateModRoute = () => {
    const [targetNodeId, targetParam] = newModTarget.split('::');
    if (!targetNodeId || !targetParam) return;
    onAddModRoute({
      source: newModSource,
      targetNodeId,
      targetParam,
      depth: 0.35,
      enabled: true,
    });
  };

  const renderNodeCard = (node: RoutedFxNode, globalIndex: number) => {
    const def = VST3_FX_PLUGINS.find((p) => p.id === node.pluginId);
    if (!def) return null;
    const isSelected = selectedNode?.instanceId === node.instanceId;
    const activeMods = modRoutes.filter(
      (r) => r.enabled && r.targetNodeId === node.instanceId
    );

    return (
      <React.Fragment key={node.instanceId}>
        {/* Animated patch cable connector */}
        <div className="flex items-center shrink-0">
          <svg width="24" height="16" viewBox="0 0 24 16" className="shrink-0" aria-hidden="true">
            <line
              x1="0"
              y1="8"
              x2="24"
              y2="8"
              stroke={node.bypassed ? '#334155' : audioActive ? '#06B6D4' : '#3B4558'}
              strokeWidth="2"
              className={audioActive && !node.bypassed ? 'signal-cable-active' : ''}
            />
            <polygon
              points="18,4 24,8 18,12"
              fill={node.bypassed ? '#334155' : audioActive ? '#06B6D4' : '#475569'}
            />
          </svg>
        </div>

        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-polygrid-node', node.instanceId);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverZone(node.instanceId);
          }}
          onDragLeave={() => setDragOverZone(null)}
          onDrop={(e) => handleDropOnNode(e, node)}
          onClick={() => onSelectNode(node.instanceId)}
          className={`group relative w-[158px] shrink-0 rounded-md border p-2.5 cursor-pointer transition-colors select-none ${
            dragOverZone === node.instanceId
              ? 'border-cyan-400 bg-[#17212E]'
              : isSelected
              ? 'border-amber-500/80 bg-[#171B24]'
              : 'border-[#232936] bg-[#12161E] hover:border-[#374151]'
          } ${node.bypassed ? 'opacity-55' : ''}`}
        >
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="font-mono text-[11px] font-semibold text-amber-400 tabular-nums">
              {String(globalIndex + 1).padStart(2, '0')} · {def.shortCode}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPopoutFx(node.instanceId);
                }}
                title="Pop out persistent FX window"
                className="p-1 rounded text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleBypass(node.instanceId);
                }}
                title={node.bypassed ? 'Enable node' : 'Bypass node'}
                className={`p-1 rounded transition-colors ${
                  node.bypassed
                    ? 'text-slate-500 hover:text-slate-300'
                    : 'text-cyan-400 hover:bg-cyan-500/10'
                }`}
              >
                <Power className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFx(node.instanceId);
                }}
                title="Remove from signal path"
                className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="text-xs font-medium text-slate-100 truncate">{def.name}</div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
            <span>Mix {Math.round(node.mix * 100)}%</span>
            <span>{activeMods.length > 0 ? `${activeMods.length} Mod` : node.bus === 'parallel' ? 'Send B' : 'Main'}</span>
          </div>

          {/* Reorder & Bus quick controls */}
          <div className="mt-2 pt-1.5 border-t border-[#1E2430] flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (globalIndex > 0) onReorderFx(node.instanceId, globalIndex - 1);
                }}
                disabled={globalIndex === 0}
                title="Move earlier in chain"
                className="p-1 rounded text-slate-400 hover:text-slate-100 disabled:opacity-30"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (globalIndex < chain.length - 1) onReorderFx(node.instanceId, globalIndex + 1);
                }}
                disabled={globalIndex === chain.length - 1}
                title="Move later in chain"
                className="p-1 rounded text-slate-400 hover:text-slate-100 disabled:opacity-30"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {topology === 'parallel-split' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleBus(node.instanceId);
                }}
                className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#1A202B] text-slate-300 hover:text-cyan-300 border border-[#283040] whitespace-nowrap"
              >
                {node.bus === 'main' ? 'To Bus B' : 'To Main'}
              </button>
            )}
          </div>
        </div>
      </React.Fragment>
    );
  };

  return (
    <section
      id="signal-path"
      className="border border-[#1F2430] rounded-lg bg-[#101319] overflow-hidden"
    >
      {/* Router Header Strip */}
      <div className="px-4 py-3 border-b border-[#1F2430] flex flex-wrap items-center justify-between gap-3 bg-[#131720]">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap">
              Modular Signal Routing Engine
            </h2>
          </div>
          <span className="text-xs text-slate-400 hidden md:inline truncate">
            {activeInstrument.name} · {chain.length} Active FX {chain.length === 1 ? 'Node' : 'Nodes'} · {modRoutes.filter((r) => r.enabled).length} Mod Routes
          </span>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Topology Toggle */}
          <div className="flex items-center p-0.5 rounded-md bg-[#0B0D11] border border-[#202634]">
            <button
              type="button"
              onClick={() => onSetTopology('series')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                topology === 'series'
                  ? 'bg-[#1D2330] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Series Chain
            </button>
            <button
              type="button"
              onClick={() => onSetTopology('parallel-split')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                topology === 'parallel-split'
                  ? 'bg-[#1D2330] text-cyan-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Parallel Dual-Bus
            </button>
          </div>

          {topology === 'parallel-split' && (
            <div className="px-2.5 py-1 rounded-md bg-[#0B0D11] border border-[#202634] w-[196px]">
              <HardwareSlider
                midiId="router.parallelBusMix"
                label="Bus B"
                min={0}
                max={1}
                step={0.02}
                value={parallelBusMix}
                displayText={`${Math.round(parallelBusMix * 100)}%`}
                onChange={onSetParallelMix}
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowModMatrix((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showModMatrix
                ? 'bg-[#18212E] border-cyan-500/50 text-cyan-300'
                : 'bg-[#0E1117] border-[#232936] text-slate-300 hover:text-white'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span>Modulation Matrix</span>
          </button>
        </div>
      </div>

      {/* Interactive Signal Flow Lanes */}
      <div className="p-4 space-y-3 bg-[#0C0F14]">
        {/* Main Serial / Bus A Lane */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverZone('main');
          }}
          onDragLeave={() => setDragOverZone(null)}
          onDrop={(e) => handleDropOnBus(e, 'main')}
          className={`flex items-center gap-1 overflow-x-auto pb-2 pt-1 px-2 rounded-md border transition-colors min-h-[116px] ${
            dragOverZone === 'main'
              ? 'border-cyan-400/80 bg-cyan-950/15'
              : 'border-[#1C212C] bg-[#0F131A]'
          }`}
        >
          {/* Instrument Source Node */}
          <div className="w-[152px] shrink-0 rounded-md border border-amber-500/40 bg-[#151922] p-2.5">
            <div className="text-[11px] font-mono text-amber-400 uppercase tracking-wide">
              Source · VST3
            </div>
            <div className="text-xs font-semibold text-slate-100 truncate mt-0.5">
              {activeInstrument.name}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 truncate">
              {activeInstrument.voicesLabel}
            </div>
          </div>

          {mainNodes.map((node) => {
            const globalIdx = chain.findIndex((n) => n.instanceId === node.instanceId);
            return renderNodeCard(node, globalIdx);
          })}

          {/* Drop target indicator */}
          <div className="flex items-center shrink-0">
            <svg width="20" height="16" viewBox="0 0 20 16" className="shrink-0" aria-hidden="true">
              <line
                x1="0"
                y1="8"
                x2="20"
                y2="8"
                stroke={audioActive ? '#06B6D4' : '#334155'}
                strokeWidth="2"
                className={audioActive ? 'signal-cable-active' : ''}
              />
            </svg>
            <div className="px-3 py-4 rounded-md border border-dashed border-[#2A3242] text-center min-w-[136px] text-[11px] text-slate-400">
              Drop FX onto Main Bus
            </div>
          </div>

          {/* Master Sum Output Node */}
          <div className="flex items-center shrink-0 ml-auto pl-1">
            <svg width="20" height="16" viewBox="0 0 20 16" className="shrink-0" aria-hidden="true">
              <line
                x1="0"
                y1="8"
                x2="20"
                y2="8"
                stroke={audioActive ? '#F59E0B' : '#334155'}
                strokeWidth="2"
                className={audioActive ? 'signal-cable-active' : ''}
              />
            </svg>
            <div className="w-[118px] shrink-0 rounded-md border border-[#2B3344] bg-[#141820] p-2.5 text-right">
              <div className="text-[11px] font-mono text-cyan-400">Master Sum</div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5">Stereo Limiter</div>
              <div className="text-[11px] text-slate-400 font-mono mt-1">Out 1–2</div>
            </div>
          </div>
        </div>

        {/* Parallel Send Bus B Lane */}
        {topology === 'parallel-split' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverZone('parallel');
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={(e) => handleDropOnBus(e, 'parallel')}
            className={`flex items-center gap-1 overflow-x-auto pb-2 pt-1 px-2 rounded-md border transition-colors min-h-[104px] ${
              dragOverZone === 'parallel'
                ? 'border-cyan-400/80 bg-cyan-950/20'
                : 'border-[#1C212C] bg-[#0D1118]'
            }`}
          >
            <div className="w-[152px] shrink-0 rounded-md border border-cyan-500/40 bg-[#121A24] p-2.5">
              <div className="text-[11px] font-mono text-cyan-400">Parallel Send B</div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5">Aux Split Bus</div>
              <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-1">
                Return {Math.round(parallelBusMix * 100)}%
              </div>
            </div>

            {parallelNodes.map((node) => {
              const globalIdx = chain.findIndex((n) => n.instanceId === node.instanceId);
              return renderNodeCard(node, globalIdx);
            })}

            <div className="flex items-center shrink-0">
              <svg width="20" height="16" viewBox="0 0 20 16" className="shrink-0" aria-hidden="true">
                <line
                  x1="0"
                  y1="8"
                  x2="20"
                  y2="8"
                  stroke={audioActive && parallelNodes.length > 0 ? '#06B6D4' : '#334155'}
                  strokeWidth="2"
                  className={audioActive && parallelNodes.length > 0 ? 'signal-cable-active' : ''}
                />
              </svg>
              <div className="px-3 py-3.5 rounded-md border border-dashed border-[#2A3242] text-center min-w-[156px] text-[11px] text-slate-400">
                Drop Delay / Reverb for Bus B
              </div>
            </div>
          </div>
        )}

        {/* Selected FX Node Real-Time DSP Parameters (Protility Rotary Knobs & Chamfer Bar) */}
        {selectedNode && selectedPluginDef && (
          <div className="rounded-md border border-[#232834] bg-[#121419] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-[#1E232E]">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-3.5 h-3.5 text-[#FF6A00]" />
                <span className="text-xs font-semibold text-slate-100">
                  {selectedPluginDef.name}
                </span>
                <span className="text-xs text-slate-400">
                  {selectedPluginDef.vendor} · {selectedPluginDef.category}
                </span>
              </div>
              <div className="w-44">
                <HardwareSlider
                  midiId={`fx.${selectedNode.instanceId}.mix`}
                  label={`${selectedPluginDef.shortCode} Mix`}
                  variant="chamfer"
                  min={0}
                  max={1}
                  step={0.02}
                  value={selectedNode.mix}
                  displayText={`Mix ${Math.round(selectedNode.mix * 100)}%`}
                  onChange={(v) => onUpdateFxMix(selectedNode.instanceId, v)}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 items-center justify-items-center py-1">
              {selectedPluginDef.params.map((param) => {
                const val = selectedNode.params[param.key] ?? param.defaultValue;
                const isModded = modRoutes.some(
                  (r) =>
                    r.enabled &&
                    r.targetNodeId === selectedNode.instanceId &&
                    r.targetParam === param.key
                );
                const isBipolar = param.min < 0 && param.max > 0;
                return (
                  <RotaryKnob
                    key={param.key}
                    midiId={`fx.${selectedNode.instanceId}.${param.key}`}
                    label={param.label}
                    value={val}
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    defaultValue={param.defaultValue}
                    unit={param.unit}
                    size={82}
                    bipolar={isBipolar}
                    modulated={isModded}
                    onChange={(nextVal) =>
                      onUpdateFxParam(selectedNode.instanceId, param.key, nextVal)
                    }
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Console Fader Bank (Brushed Aluminum Vertical Faders for Routed FX & Bus Mix) */}
        {chain.length > 0 && (
          <div className="rounded-md border border-[#1E2430] bg-[#1A1D24] px-3 py-2.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-slate-300">
                Signal Bus Fader Bank
              </span>
              <span className="text-[11px] text-slate-400">
                Vertical console faders for routed FX mix &amp; parallel return
              </span>
            </div>
            <div className="flex items-end gap-3 overflow-x-auto pb-1">
              {chain.map((node) => {
                const def = VST3_FX_PLUGINS.find((p) => p.id === node.pluginId);
                if (!def) return null;
                const isSel = selectedNode?.instanceId === node.instanceId;
                return (
                  <div
                    key={node.instanceId}
                    className={`flex flex-col items-center gap-1.5 px-2.5 py-2 rounded border shrink-0 ${
                      isSel
                        ? 'border-amber-500/60 bg-[#21252E]'
                        : 'border-[#2B303C] bg-[#161920]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleBypass(node.instanceId)}
                      className={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                        node.bypassed
                          ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
                          : 'text-slate-400 border-[#2D3340] bg-[#111318]'
                      }`}
                    >
                      {node.bypassed ? 'Bypass' : 'Active'}
                    </button>

                    <ConsoleVerticalFader
                      midiId={`fx.${node.instanceId}.mix`}
                      label={def.shortCode}
                      value={node.mix}
                      min={0}
                      max={1}
                      step={0.02}
                      heightClass="h-24"
                      displayText={`${Math.round(node.mix * 100)}%`}
                      onChange={(v) => onUpdateFxMix(node.instanceId, v)}
                    />

                    <button
                      type="button"
                      onClick={() => onSelectNode(node.instanceId)}
                      className={`text-[9px] font-mono px-2 py-0.5 rounded-full border ${
                        isSel
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                          : 'bg-[#0E1015] text-slate-400 border-[#2A303B] hover:text-white'
                      }`}
                    >
                      select
                    </button>
                  </div>
                );
              })}

              {topology === 'parallel-split' && (
                <div className="flex flex-col items-center gap-1.5 px-2.5 py-2 rounded border border-cyan-500/35 bg-[#151D26] shrink-0">
                  <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 text-cyan-300">
                    Bus B
                  </span>
                  <ConsoleVerticalFader
                    midiId="router.parallelBusMix"
                    label="Return"
                    value={parallelBusMix}
                    min={0}
                    max={1}
                    step={0.02}
                    heightClass="h-24"
                    displayText={`${Math.round(parallelBusMix * 100)}%`}
                    onChange={onSetParallelMix}
                  />
                  <span className="text-[9px] font-mono text-cyan-400 py-0.5">aux</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Real-Time Parameter Modulation Matrix */}
        {showModMatrix && (
          <div className="rounded-md border border-[#1E2532] bg-[#10141C] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Real-Time Modulation Matrix
                </span>
                <span className="text-xs text-slate-400">
                  LFOs &amp; Envelope Follower targeting active instrument or FX DSP parameters
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={newModSource}
                  onChange={(e) => setNewModSource(e.target.value as ModulationSourceId)}
                  className="bg-[#0B0D11] border border-[#252D3D] rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  aria-label="Modulation Source"
                >
                  <option value="lfo1">LFO 1</option>
                  <option value="lfo2">LFO 2</option>
                  <option value="env">Audio Env</option>
                </select>
                <span className="text-xs text-slate-500">→</span>
                <select
                  value={newModTarget}
                  onChange={(e) => setNewModTarget(e.target.value)}
                  className="bg-[#0B0D11] border border-[#252D3D] rounded px-2 py-1 text-xs text-slate-200 max-w-[200px] focus:outline-none focus:border-cyan-500"
                  aria-label="Modulation Target"
                >
                  {availableModTargets.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCreateModRoute}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1B2432] hover:bg-[#243042] text-cyan-300 text-xs font-medium border border-cyan-500/30 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Assign</span>
                </button>
              </div>
            </div>

            {/* LFO Source Controls */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['lfo1', 'lfo2', 'env'] as ModulationSourceId[]).map((srcId) => {
                const src = modSources[srcId];
                const liveVal = modValues[srcId] ?? 0;
                const meterPct = srcId === 'env' ? liveVal * 100 : (liveVal + 1) * 50;
                return (
                  <div
                    key={srcId}
                    className="rounded border border-[#1D2330] bg-[#0B0E14] px-3 py-2 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-200">{src.label}</span>
                      <span className="font-mono text-[11px] text-cyan-400 tabular-nums">
                        {srcId === 'env' ? `${Math.round(liveVal * 100)}%` : `${src.rateHz.toFixed(2)} Hz`}
                      </span>
                    </div>
                    {/* Live modulation bar */}
                    <div className="h-1.5 w-full rounded bg-[#1A202B] overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-[width] duration-75"
                        style={{ width: `${Math.max(4, Math.min(100, meterPct))}%` }}
                      />
                    </div>
                    {srcId !== 'env' ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={src.shape}
                          onChange={(e) =>
                            onUpdateModSource(srcId, {
                              shape: e.target.value as ModulationSourceState['shape'],
                            })
                          }
                          className="bg-[#12161E] border border-[#232936] rounded px-1.5 py-0.5 text-[11px] text-slate-300"
                          aria-label={`${src.label} waveform`}
                        >
                          <option value="sine">Sine</option>
                          <option value="triangle">Tri</option>
                          <option value="sawtooth">Saw</option>
                          <option value="square">Square</option>
                        </select>
                        <div className="flex-1">
                          <HardwareSlider
                            midiId={`mod.${srcId}.rateHz`}
                            label={`${src.label} Rate`}
                            min={0.05}
                            max={6.0}
                            step={0.05}
                            value={src.rateHz}
                            onChange={(v) => onUpdateModSource(srcId, { rateHz: v })}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        Tracks note velocity &amp; decay envelope
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Active Mod Routes */}
            {modRoutes.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {modRoutes.map((route) => {
                  const targetLabel =
                    availableModTargets.find(
                      (t) => t.value === `${route.targetNodeId}::${route.targetParam}`
                    )?.label ?? `${route.targetNodeId} · ${route.targetParam}`;

                  return (
                    <div
                      key={route.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#1E2430] bg-[#0D1017] px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateModRoute(route.id, { enabled: !route.enabled })
                        }
                        className={`text-[11px] font-mono px-1.5 py-0.5 rounded border whitespace-nowrap ${
                          route.enabled
                            ? 'border-cyan-500/40 text-cyan-300 bg-cyan-950/30'
                            : 'border-[#252D3D] text-slate-500'
                        }`}
                      >
                        {modSources[route.source].label}
                      </button>
                      <span className="text-xs text-slate-300 truncate flex-1">{targetLabel}</span>
                      <div className="w-28">
                        <HardwareSlider
                          midiId={`mod.route.${route.id}.depth`}
                          label={`${modSources[route.source].label} Depth`}
                          min={-1}
                          max={1}
                          step={0.05}
                          bipolar
                          value={route.depth}
                          displayText={`${route.depth > 0 ? '+' : ''}${Math.round(route.depth * 100)}%`}
                          onChange={(v) => onUpdateModRoute(route.id, { depth: v })}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveModRoute(route.id)}
                        className="p-1 text-slate-500 hover:text-rose-400"
                        title="Remove modulation route"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
