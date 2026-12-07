import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  Download,
  ExternalLink,
  Layers,
  Minus,
  Play,
  Plus,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { midiUsbManager } from './audio/MidiUsbManager';
import { polyGridAudio } from './audio/PolyGridAudioEngine';
import { FxSidePanel } from './components/FxSidePanel';
import { InstrumentThumbnail } from './components/InstrumentThumbnail';
import {
  AutoPlayMode,
  AutoPlayRate,
  ControllerPadMode,
  ControllerProfileId,
  LeftControllerSidebar,
} from './components/LeftControllerSidebar';
import { MasterRecorderBar } from './components/MasterRecorderBar';
import { MidiUsbPanel } from './components/MidiUsbPanel';
import { ModularSignalRouter } from './components/ModularSignalRouter';
import { PerformanceKeyboard } from './components/PerformanceKeyboard';
import { FxPopoutWindow, InstrumentPopoutWindow } from './components/PluginPopoutWindow';
import { SignalScopeCanvas } from './components/SignalScopeCanvas';
import { HardwareSlider } from './components/StudioControls';
import { MidiLearnProvider, useMidiLearn } from './context/MidiLearnContext';
import { FACTORY_PATCHES, VST3_FX_PLUGINS } from './data/fxPlugins';
import { VST3_INSTRUMENTS } from './data/instruments';
import {
  FxPluginId,
  InstrumentCategory,
  InstrumentOverrideParams,
  MidiDeviceInfo,
  MidiEventEntry,
  ModulationRoute,
  ModulationSourceId,
  ModulationSourceState,
  OpenFxWindowState,
  OpenInstrumentInstance,
  PresetPatch,
  RecorderDurationMinutes,
  RoutedFxNode,
  RoutingTopology,
  SignalBusAssignment,
  UsbDeviceInfo,
  VstInstrument,
} from './types/polygrid';

const CATEGORIES: Array<'All' | InstrumentCategory> = [
  'All',
  'Analog Synth',
  'Wavetable & FM',
  'Keys & Organs',
  'Strings & Acoustic',
  'Drums & Perc',
];

const DEFAULT_PATTERN = [0, -1, 7, -1, 12, -1, 4, 7, 0, -1, 11, -1, 7, 4, -1, 2];

function buildNodeFromPlugin(
  pluginId: FxPluginId,
  bus: SignalBusAssignment,
  customParams?: Record<string, number>,
  mix = 0.7
): RoutedFxNode {
  const def = VST3_FX_PLUGINS.find((p) => p.id === pluginId) ?? VST3_FX_PLUGINS[0];
  const params: Record<string, number> = {};
  def.params.forEach((p) => {
    params[p.key] = customParams?.[p.key] ?? p.defaultValue;
  });
  return {
    instanceId: `${pluginId}-${Math.random().toString(36).slice(2, 8)}`,
    pluginId,
    bypassed: false,
    bus,
    mix,
    params,
  };
}

function getInitialOverrides(inst: VstInstrument): InstrumentOverrideParams {
  return {
    cutoffHz: inst.recipe.cutoffHz,
    resonance: inst.recipe.resonance,
    attack: inst.recipe.attack,
    decay: inst.recipe.decay,
    sustain: inst.recipe.sustain,
    release: inst.recipe.release,
    detuneCents: inst.recipe.detuneCents,
    subMix: inst.recipe.subMix,
  };
}

function createOpenInstrument(
  inst: VstInstrument,
  zIndex: number,
  offsetIndex = 0,
  windowOpen = false
): OpenInstrumentInstance {
  return {
    instanceId: `inst-${inst.id}-${Math.random().toString(36).slice(2, 7)}`,
    instrumentId: inst.id,
    armed: true,
    muted: false,
    hold: false,
    gain: 0.85,
    transpose: 0,
    midiChannel: 0,
    overrides: getInitialOverrides(inst),
    windowOpen,
    pinned: true,
    minimized: false,
    x: 96 + (offsetIndex % 5) * 42,
    y: 120 + (offsetIndex % 4) * 36,
    zIndex,
  };
}

function PolyGridWorkspace() {
  const midiLearn = useMidiLearn();
  const midiLearnRef = useRef(midiLearn);
  midiLearnRef.current = midiLearn;

  const initialPatch = FACTORY_PATCHES[0];
  const initialInstrument =
    VST3_INSTRUMENTS.find((i) => i.id === initialPatch.instrumentId) ?? VST3_INSTRUMENTS[0];

  const [openInstruments, setOpenInstruments] = useState<OpenInstrumentInstance[]>(() => [
    createOpenInstrument(initialInstrument, 40, 0, false),
  ]);
  const [focusedInstanceId, setFocusedInstanceId] = useState<string>(
    () => openInstruments[0]?.instanceId ?? ''
  );

  const [openFxWindows, setOpenFxWindows] = useState<OpenFxWindowState[]>([]);
  const topZRef = useRef(50);

  const [categoryFilter, setCategoryFilter] = useState<'All' | InstrumentCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [topology, setTopology] = useState<RoutingTopology>(initialPatch.topology);
  const [parallelBusMix, setParallelBusMix] = useState<number>(initialPatch.parallelBusMix);
  const [chain, setChain] = useState<RoutedFxNode[]>(() =>
    initialPatch.chain.map((item) =>
      buildNodeFromPlugin(item.pluginId, item.bus, item.params, item.mix)
    )
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>(initialPatch.id);

  const [modSources, setModSources] = useState<Record<ModulationSourceId, ModulationSourceState>>({
    lfo1: { id: 'lfo1', label: 'LFO 1', rateHz: 0.45, shape: 'sine', currentValue: 0 },
    lfo2: { id: 'lfo2', label: 'LFO 2', rateHz: 1.6, shape: 'triangle', currentValue: 0 },
    env: { id: 'env', label: 'Audio Env', rateHz: 0, shape: 'sine', currentValue: 0 },
  });

  const [modRoutes, setModRoutes] = useState<ModulationRoute[]>(() => [
    {
      id: 'mod-init-1',
      source: 'lfo1',
      targetNodeId: 'instrument',
      targetParam: 'cutoffHz',
      depth: 0.32,
      enabled: true,
    },
  ]);

  const [modValues, setModValues] = useState<Record<ModulationSourceId, number>>({
    lfo1: 0,
    lfo2: 0,
    env: 0,
  });

  const [audioActive, setAudioActive] = useState(false);
  const [masterVol, setMasterVol] = useState(0.82);
  const [peakDb, setPeakDb] = useState(-60);
  const [bpm, setBpm] = useState(118);
  const [octave, setOctave] = useState(3);
  const [sequencerRunning, setSequencerRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [stepPattern, setStepPattern] = useState<number[]>(DEFAULT_PATTERN);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Master WAV Recorder State (1, 3, 10, 20 minutes)
  const [recDurationMins, setRecDurationMins] = useState<RecorderDurationMinutes>(1);
  const [isRecording, setIsRecording] = useState(false);
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [recTargetSec, setRecTargetSec] = useState(60);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recCompletedNotice, setRecCompletedNotice] = useState(false);

  // Grid Auto-Play & Per-Grid Solo / Mute / Hold State
  const [autoPlayActive, setAutoPlayActive] = useState(false);
  const [autoPlayMode, setAutoPlayMode] = useState<AutoPlayMode>('cycle-24');
  const [autoPlayRate, setAutoPlayRate] = useState<AutoPlayRate>('1/2');
  const [autoPlaySlotIndex, setAutoPlaySlotIndex] = useState(1);
  const [soloedIds, setSoloedIds] = useState<string[]>([]);
  const [mutedIds, setMutedIds] = useState<string[]>([]);
  const [heldCubeIds, setHeldCubeIds] = useState<string[]>([]);

  // MIDI & USB Hardware + Akai APC Mini / MPD 218 Controller State
  const [showHardwareDrawer, setShowHardwareDrawer] = useState(false);
  const [controllerProfile, setControllerProfile] =
    useState<ControllerProfileId>('akai-apc-mini');
  const [padMode, setPadMode] = useState<ControllerPadMode>('trigger-grid');
  const [midiConnected, setMidiConnected] = useState(false);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [usbError, setUsbError] = useState<string | null>(null);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [usbDevices, setUsbDevices] = useState<UsbDeviceInfo[]>([]);
  const [activeMidiInputId, setActiveMidiInputId] = useState<string>('all');
  const [midiLogs, setMidiLogs] = useState<MidiEventEntry[]>([]);
  const [lastHardwareLabel, setLastHardwareLabel] = useState<string | null>(null);

  const stepRef = useRef(0);
  const autoPlayIdxRef = useRef(0);

  const activeInstance = useMemo(
    () =>
      openInstruments.find((i) => i.instanceId === focusedInstanceId) ??
      openInstruments[0],
    [openInstruments, focusedInstanceId]
  );

  const activeInstrument = useMemo(
    () =>
      VST3_INSTRUMENTS.find((d) => d.id === activeInstance?.instrumentId) ??
      VST3_INSTRUMENTS[0],
    [activeInstance]
  );

  const nextZIndex = () => {
    topZRef.current += 1;
    return topZRef.current;
  };

  const playableGridInstruments = useMemo(() => {
    const hasSolo = soloedIds.length > 0;
    return VST3_INSTRUMENTS.filter((inst) => {
      if (mutedIds.includes(inst.id)) return false;
      if (hasSolo && !soloedIds.includes(inst.id)) return false;
      return true;
    });
  }, [soloedIds, mutedIds]);

  const toggleGridSolo = useCallback((instrumentId: string) => {
    setSoloedIds((prev) =>
      prev.includes(instrumentId)
        ? prev.filter((id) => id !== instrumentId)
        : [...prev, instrumentId]
    );
  }, []);

  const toggleGridMute = useCallback((instrumentId: string) => {
    setMutedIds((prev) =>
      prev.includes(instrumentId)
        ? prev.filter((id) => id !== instrumentId)
        : [...prev, instrumentId]
    );
  }, []);

  const toggleGridHold = useCallback(
    async (inst: VstInstrument) => {
      const currentlyHeld = heldCubeIds.includes(inst.id);
      if (currentlyHeld) {
        setHeldCubeIds((prev) => prev.filter((id) => id !== inst.id));
        polyGridAudio.stopHoldCube(inst.id);
        return;
      }

      await polyGridAudio.ensureContext();
      setAudioActive(true);
      const hasSolo = soloedIds.length > 0;
      const isMuted =
        mutedIds.includes(inst.id) || (hasSolo && !soloedIds.includes(inst.id));
      setHeldCubeIds((prev) => [...prev, inst.id]);
      void polyGridAudio.startHoldCube(inst, (octave + 1) * 12, isMuted);
    },
    [heldCubeIds, mutedIds, soloedIds, octave]
  );

  // Sync audio engine state (applying grid Solo / Mute rules cleanly)
  useEffect(() => {
    const hasSolo = soloedIds.length > 0;
    const effectiveInstances = openInstruments.map((inst) => ({
      ...inst,
      muted:
        inst.muted ||
        mutedIds.includes(inst.instrumentId) ||
        (hasSolo && !soloedIds.includes(inst.instrumentId)),
    }));
    polyGridAudio.setInstrumentInstances(
      effectiveInstances,
      VST3_INSTRUMENTS,
      activeInstance?.instanceId ?? null
    );
    polyGridAudio.syncHeldCubesMuteState(soloedIds, mutedIds);
  }, [openInstruments, activeInstance, soloedIds, mutedIds]);

  useEffect(() => {
    polyGridAudio.rebuildSignalGraph(chain, topology, parallelBusMix);
  }, [chain, topology, parallelBusMix]);

  useEffect(() => {
    polyGridAudio.setModulationConfig(modSources, modRoutes);
  }, [modSources, modRoutes]);

  // Poll live modulation source values + WAV recorder progress
  useEffect(() => {
    const id = window.setInterval(() => {
      setModValues(polyGridAudio.getModSourceValues());
      const prog = polyGridAudio.getRecorderProgress();
      setIsRecording(prog.isRecording);
      if (prog.isRecording) {
        setRecElapsedSec(prog.elapsedSec);
        setRecTargetSec(prog.targetSec);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  // Sync APC Mini LED matrix when active slot changes
  useEffect(() => {
    if (midiConnected && controllerProfile === 'akai-apc-mini') {
      midiUsbManager.syncApcMiniLeds(activeInstrument.slotIndex);
    }
  }, [midiConnected, controllerProfile, activeInstrument.slotIndex]);

  // Load previously paired WebUSB devices on mount
  useEffect(() => {
    void midiUsbManager.getPairedUsbDevices().then(setUsbDevices);
  }, []);

  const activateAudio = useCallback(async () => {
    await polyGridAudio.ensureContext();
    setAudioActive(true);
  }, []);

  const handleUpdateFocusedParam = useCallback(
    (key: keyof InstrumentOverrideParams, value: number) => {
      if (!activeInstance) return;
      setOpenInstruments((prev) =>
        prev.map((inst) => {
          if (inst.instanceId !== activeInstance.instanceId) return inst;
          const nextOverrides = { ...inst.overrides, [key]: value };
          polyGridAudio.updateSingleInstanceParams(inst.instanceId, nextOverrides);
          return { ...inst, overrides: nextOverrides };
        })
      );
    },
    [activeInstance]
  );

  const handleSelectInstrument = useCallback(
    async (inst: VstInstrument, audition = true, asNewLayer = false) => {
      if (asNewLayer) {
        const created = createOpenInstrument(
          inst,
          nextZIndex(),
          openInstruments.length,
          true
        );
        setOpenInstruments((prev) => [...prev, created]);
        setFocusedInstanceId(created.instanceId);
        if (audition) {
          await activateAudio();
          void polyGridAudio.playPreviewChord((octave + 1) * 12, created.instanceId);
        }
        return;
      }

      // Check if this instrument is already in our open rack; if so, focus it, otherwise replace focused slot (keeping any pinned popout windows untouched!)
      const existing = openInstruments.find((o) => o.instrumentId === inst.id);
      if (existing) {
        setFocusedInstanceId(existing.instanceId);
        if (audition) {
          await activateAudio();
          void polyGridAudio.playPreviewChord((octave + 1) * 12, existing.instanceId);
        }
        return;
      }

      const current = openInstruments.find((o) => o.instanceId === focusedInstanceId);
      if (current && current.windowOpen && current.pinned) {
        // Because the focused window is pinned open, open this new instrument alongside it!
        const created = createOpenInstrument(
          inst,
          nextZIndex(),
          openInstruments.length,
          false
        );
        setOpenInstruments((prev) => [...prev, created]);
        setFocusedInstanceId(created.instanceId);
        if (audition) {
          await activateAudio();
          void polyGridAudio.playPreviewChord((octave + 1) * 12, created.instanceId);
        }
        return;
      }

      // Swap unpinned focused slot cleanly
      const targetId = current?.instanceId ?? openInstruments[0]?.instanceId;
      setOpenInstruments((prev) =>
        prev.map((o) =>
          o.instanceId === targetId
            ? {
                ...o,
                instrumentId: inst.id,
                overrides: getInitialOverrides(inst),
              }
            : o
        )
      );
      if (audition) {
        await activateAudio();
        void polyGridAudio.playPreviewChord((octave + 1) * 12, targetId);
      }
    },
    [activateAudio, focusedInstanceId, octave, openInstruments]
  );

  const handlePopoutInstrumentCube = async (inst: VstInstrument) => {
    const existing = openInstruments.find((o) => o.instrumentId === inst.id);
    if (existing) {
      setOpenInstruments((prev) =>
        prev.map((o) =>
          o.instanceId === existing.instanceId
            ? { ...o, windowOpen: true, minimized: false, pinned: true, zIndex: nextZIndex() }
            : o
        )
      );
      setFocusedInstanceId(existing.instanceId);
      await activateAudio();
      return;
    }

    const created = createOpenInstrument(inst, nextZIndex(), openInstruments.length, true);
    setOpenInstruments((prev) => [...prev, created]);
    setFocusedInstanceId(created.instanceId);
    await activateAudio();
    void polyGridAudio.playPreviewChord((octave + 1) * 12, created.instanceId);
  };

  // Wire Real-Time Web MIDI Callbacks (Standard, Akai APC Mini, Akai MPD 218)
  const midiStateRef = useRef({
    controllerProfile,
    padMode,
    octave,
    chain,
    selectedNodeId,
    activeInstance,
  });
  midiStateRef.current = {
    controllerProfile,
    padMode,
    octave,
    chain,
    selectedNodeId,
    activeInstance,
  };

  useEffect(() => {
    midiUsbManager.setCallbacks({
      onNoteOn: (note, velocity, channel, sourceName) => {
        const st = midiStateRef.current;
        void activateAudio();

        // Akai APC Mini (Notes 0-23) or Akai MPD 218 (Notes 36-59) Grid Cube Triggering
        if (st.padMode === 'trigger-grid' && st.controllerProfile === 'akai-apc-mini' && note >= 0 && note < 24) {
          const cube = VST3_INSTRUMENTS[note];
          if (cube) {
            setLastHardwareLabel(`APC Mini Pad ${note + 1} → ${cube.name}`);
            void handleSelectInstrument(cube, true, false);
            return;
          }
        }
        if (st.padMode === 'trigger-grid' && st.controllerProfile === 'akai-mpd-218' && note >= 36 && note < 60) {
          const cube = VST3_INSTRUMENTS[note - 36];
          if (cube) {
            setLastHardwareLabel(`MPD 218 Pad ${note - 35} → ${cube.name}`);
            void handleSelectInstrument(cube, true, false);
            return;
          }
        }

        setLastHardwareLabel(`${sourceName} · Note ${note} Ch ${channel}`);
        void polyGridAudio.noteOn(note, velocity, channel);
      },
      onNoteOff: (note, _channel) => {
        polyGridAudio.noteOff(note);
      },
      onControlChange: (cc, normVal, channel, sourceName) => {
        const st = midiStateRef.current;
        setLastHardwareLabel(`${sourceName} · CC${cc} ${Math.round(normVal * 100)}%`);

        if (midiLearnRef.current?.handleIncomingCC(cc, normVal, channel, sourceName)) {
          return;
        }

        // Akai APC Mini 9 Faders (CC 48 - 56)
        if (st.controllerProfile === 'akai-apc-mini' && cc >= 48 && cc <= 56) {
          if (cc === 48) {
            handleUpdateFocusedParam('cutoffHz', 120 + normVal * 11880);
          } else if (cc === 49) {
            handleUpdateFocusedParam('resonance', 0.5 + normVal * 13.5);
          } else if (cc === 50) {
            handleUpdateFocusedParam('attack', 0.002 + normVal * 0.798);
          } else if (cc === 51) {
            handleUpdateFocusedParam('release', 0.05 + normVal * 2.15);
          } else if (cc === 52) {
            setModSources((prev) => ({
              ...prev,
              lfo1: { ...prev.lfo1, rateHz: 0.05 + normVal * 5.95 },
            }));
          } else if (cc === 53) {
            setParallelBusMix(normVal);
            polyGridAudio.updateParallelMix(normVal);
          } else if (cc === 54 && st.chain.length > 0) {
            const target = st.chain.find((n) => n.instanceId === st.selectedNodeId) ?? st.chain[0];
            polyGridAudio.updateFxNodeMix(target.instanceId, normVal, target.bypassed);
            setChain((prev) =>
              prev.map((n) => (n.instanceId === target.instanceId ? { ...n, mix: normVal } : n))
            );
          } else if (cc === 56) {
            setMasterVol(normVal);
            polyGridAudio.setMasterVolume(normVal);
          }
          return;
        }

        // Akai MPD 218 Knobs (CC 3, 9, 12, 13, 14, 15)
        if (st.controllerProfile === 'akai-mpd-218') {
          if (cc === 3) handleUpdateFocusedParam('cutoffHz', 120 + normVal * 11880);
          else if (cc === 9) handleUpdateFocusedParam('resonance', 0.5 + normVal * 13.5);
          else if (cc === 12) handleUpdateFocusedParam('attack', 0.002 + normVal * 0.798);
          else if (cc === 13) handleUpdateFocusedParam('release', 0.05 + normVal * 2.15);
          else if (cc === 14 && st.chain.length > 0) {
            const target = st.chain.find((n) => n.instanceId === st.selectedNodeId) ?? st.chain[0];
            polyGridAudio.updateFxNodeMix(target.instanceId, normVal, target.bypassed);
            setChain((prev) =>
              prev.map((n) => (n.instanceId === target.instanceId ? { ...n, mix: normVal } : n))
            );
          } else if (cc === 15) {
            setMasterVol(normVal);
            polyGridAudio.setMasterVolume(normVal);
          }
          return;
        }

        // Standard MIDI CC Mapping
        if (cc === 74) handleUpdateFocusedParam('cutoffHz', 120 + normVal * 11880);
        else if (cc === 71) handleUpdateFocusedParam('resonance', 0.5 + normVal * 13.5);
        else if (cc === 7) {
          setMasterVol(normVal);
          polyGridAudio.setMasterVolume(normVal);
        } else if (cc === 1) {
          setModSources((prev) => ({
            ...prev,
            lfo1: { ...prev.lfo1, rateHz: 0.1 + normVal * 5.5 },
          }));
        }
        void channel;
      },
      onPitchBend: (norm) => {
        polyGridAudio.setPitchBend(norm);
      },
      onDevicesChanged: (devices) => {
        setMidiDevices(devices);
      },
      onMidiEventLog: (entry) => {
        setMidiLogs((prev) => [entry, ...prev].slice(0, 24));
      },
    });
  }, [activateAudio, handleSelectInstrument, handleUpdateFocusedParam]);

  // 16-Step Sequencer Clock
  useEffect(() => {
    if (!sequencerRunning) return;
    const stepDurationMs = (60 / bpm / 4) * 1000;
    const timer = window.setInterval(() => {
      const idx = stepRef.current;
      setCurrentStep(idx);
      const offset = stepPattern[idx];
      if (offset >= 0) {
        const midi = (octave + 1) * 12 + offset;
        void polyGridAudio.noteOn(midi, 0.78);
        window.setTimeout(() => {
          polyGridAudio.noteOff(midi);
        }, Math.max(60, stepDurationMs * 0.75));
      }
      stepRef.current = (idx + 1) % 16;
    }, stepDurationMs);

    return () => window.clearInterval(timer);
  }, [sequencerRunning, bpm, octave, stepPattern]);

  // Automatic Grid Player Clock (Driven by Tempo BPM + Step Interval + Solo/Mute Grid Selection)
  useEffect(() => {
    if (!autoPlayActive) return;

    const beatMs = (60 / bpm) * 1000;
    const baseIntervalMs =
      autoPlayRate === '1/4'
        ? beatMs * 0.5
        : autoPlayRate === '1/2'
        ? beatMs
        : autoPlayRate === '1bar'
        ? beatMs * 2
        : beatMs * 4;
    const intervalMs = Math.max(70, baseIntervalMs);

    const chordProgression = [0, 5, 7, 3, 2, 9, 4, 7];

    const runStep = () => {
      const pool = playableGridInstruments;
      if (pool.length === 0) return;

      const idx = autoPlayIdxRef.current;
      const chordRoot = (octave + 1) * 12 + chordProgression[idx % chordProgression.length];

      if (autoPlayMode === 'cycle-24') {
        const cube = pool[idx % pool.length];
        setAutoPlaySlotIndex(cube.slotIndex);
        setOpenInstruments((prev) => {
          const cur = prev.find((o) => o.instanceId === focusedInstanceId) ?? prev[0];
          if (!cur) return prev;
          return prev.map((o) =>
            o.instanceId === cur.instanceId
              ? { ...o, instrumentId: cube.id, overrides: getInitialOverrides(cube) }
              : o
          );
        });
        window.setTimeout(() => {
          void polyGridAudio.playPreviewChord(chordRoot);
        }, 25);
      } else if (autoPlayMode === 'arpeggio-grid') {
        const cube = pool[(idx * 3) % pool.length];
        setAutoPlaySlotIndex(cube.slotIndex);
        setOpenInstruments((prev) => {
          const cur = prev.find((o) => o.instanceId === focusedInstanceId) ?? prev[0];
          if (!cur) return prev;
          return prev.map((o) =>
            o.instanceId === cur.instanceId
              ? { ...o, instrumentId: cube.id, overrides: getInitialOverrides(cube) }
              : o
          );
        });
        const arpOffsets = [0, 4, 7, 11, 14];
        const note = chordRoot + arpOffsets[idx % arpOffsets.length];
        window.setTimeout(() => {
          void polyGridAudio.noteOn(note, 0.8);
          window.setTimeout(() => polyGridAudio.noteOff(note), intervalMs * 0.72);
        }, 20);
      } else {
        setAutoPlaySlotIndex(activeInstrument.slotIndex);
        void polyGridAudio.playPreviewChord(chordRoot);
      }

      autoPlayIdxRef.current = idx + 1;
    };

    runStep();
    const timer = window.setInterval(runStep, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    autoPlayActive,
    autoPlayMode,
    autoPlayRate,
    bpm,
    octave,
    focusedInstanceId,
    activeInstrument.slotIndex,
    playableGridInstruments,
  ]);

  const handleToggleRecording = async () => {
    if (isRecording) {
      const { blob } = polyGridAudio.stopRecording();
      setIsRecording(false);
      if (blob) {
        setRecordedBlob(blob);
      }
      return;
    }

    await activateAudio();
    setRecCompletedNotice(false);
    setRecordedBlob(null);
    setRecElapsedSec(0);
    setRecTargetSec(recDurationMins * 60);
    await polyGridAudio.startRecording(recDurationMins, (blob, durationSec) => {
      setIsRecording(false);
      setRecordedBlob(blob);
      setRecElapsedSec(durationSec);
      setRecCompletedNotice(true);
    });
    setIsRecording(true);
  };

  const handleSaveWav = () => {
    if (!recordedBlob) return;
    const url = URL.createObjectURL(recordedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polygrid-master-${recDurationMins}m-${Date.now()}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnectMidi = useCallback(async () => {
    const res = await midiUsbManager.connectMidi();
    if (res.ok) {
      setMidiConnected(true);
      setMidiError(null);
      setMidiDevices(res.devices);
      // Auto-detect Akai APC Mini or MPD 218 if connected
      const names = res.devices.map((d) => d.name.toLowerCase());
      if (names.some((n) => n.includes('apc'))) {
        setControllerProfile('akai-apc-mini');
        midiUsbManager.syncApcMiniLeds(activeInstrument.slotIndex);
      } else if (names.some((n) => n.includes('mpd'))) {
        setControllerProfile('akai-mpd-218');
      }
    } else {
      setMidiError(res.error ?? 'Unable to open MIDI access.');
    }
  }, [activeInstrument.slotIndex]);

  useEffect(() => {
    if (midiLearn?.learningTarget && !midiConnected && midiUsbManager.isMidiSupported()) {
      void handleConnectMidi();
    }
  }, [midiLearn?.learningTarget, midiConnected, handleConnectMidi]);

  const handlePairUsb = async () => {
    const res = await midiUsbManager.requestUsbDevice();
    if (res.ok && res.device) {
      setUsbError(null);
      setUsbDevices((prev) => {
        const filtered = prev.filter((d) => d.id !== res.device!.id);
        return [...filtered, res.device!];
      });
      const nameLower = res.device.productName.toLowerCase();
      if (nameLower.includes('apc')) setControllerProfile('akai-apc-mini');
      else if (nameLower.includes('mpd')) setControllerProfile('akai-mpd-218');
    } else if (res.error) {
      setUsbError(res.error);
    }
  };

  const handleInsertFx = (
    pluginId: FxPluginId,
    bus: SignalBusAssignment,
    index?: number
  ) => {
    const newNode = buildNodeFromPlugin(pluginId, bus);
    setChain((prev) => {
      const copy = [...prev];
      if (typeof index === 'number' && index >= 0 && index <= copy.length) {
        copy.splice(index, 0, newNode);
      } else {
        copy.push(newNode);
      }
      return copy;
    });
    setSelectedNodeId(newNode.instanceId);
  };

  const handleReorderFx = (
    fromInstanceId: string,
    toIndex: number,
    targetBus?: SignalBusAssignment
  ) => {
    setChain((prev) => {
      const fromIdx = prev.findIndex((n) => n.instanceId === fromInstanceId);
      if (fromIdx < 0) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      const updated = targetBus ? { ...moved, bus: targetBus } : moved;
      const clampedIdx = Math.max(0, Math.min(copy.length, toIndex));
      copy.splice(clampedIdx, 0, updated);
      return copy;
    });
  };

  const handleRemoveFx = (instanceId: string) => {
    setChain((prev) => prev.filter((n) => n.instanceId !== instanceId));
    setOpenFxWindows((prev) => prev.filter((w) => w.nodeInstanceId !== instanceId));
    setModRoutes((prev) => prev.filter((r) => r.targetNodeId !== instanceId));
    if (selectedNodeId === instanceId) {
      setSelectedNodeId(null);
    }
  };

  const handlePopoutFx = (nodeInstanceId: string) => {
    setOpenFxWindows((prev) => {
      const existing = prev.find((w) => w.nodeInstanceId === nodeInstanceId);
      if (existing) {
        return prev.map((w) =>
          w.nodeInstanceId === nodeInstanceId
            ? { ...w, minimized: false, pinned: true, zIndex: nextZIndex() }
            : w
        );
      }
      return [
        ...prev,
        {
          nodeInstanceId,
          pinned: true,
          minimized: false,
          x: 420 + (prev.length % 4) * 38,
          y: 140 + (prev.length % 4) * 36,
          zIndex: nextZIndex(),
        },
      ];
    });
  };

  const handleToggleBypass = (instanceId: string) => {
    setChain((prev) =>
      prev.map((n) => {
        if (n.instanceId !== instanceId) return n;
        const nextBypassed = !n.bypassed;
        polyGridAudio.updateFxNodeMix(n.instanceId, n.mix, nextBypassed);
        return { ...n, bypassed: nextBypassed };
      })
    );
  };

  const handleToggleBus = (instanceId: string) => {
    setChain((prev) =>
      prev.map((n) =>
        n.instanceId === instanceId
          ? { ...n, bus: n.bus === 'main' ? 'parallel' : 'main' }
          : n
      )
    );
  };

  const handleUpdateFxParam = (instanceId: string, key: string, value: number) => {
    polyGridAudio.updateFxNodeParam(instanceId, key, value);
    setChain((prev) =>
      prev.map((n) =>
        n.instanceId === instanceId
          ? { ...n, params: { ...n.params, [key]: value } }
          : n
      )
    );
  };

  const handleUpdateFxMix = (instanceId: string, mix: number) => {
    setChain((prev) =>
      prev.map((n) => {
        if (n.instanceId !== instanceId) return n;
        polyGridAudio.updateFxNodeMix(n.instanceId, mix, n.bypassed);
        return { ...n, mix };
      })
    );
  };

  const handleLoadPreset = async (preset: PresetPatch) => {
    setActivePresetId(preset.id);
    const inst =
      VST3_INSTRUMENTS.find((i) => i.id === preset.instrumentId) ?? VST3_INSTRUMENTS[0];
    const nextInst = createOpenInstrument(inst, nextZIndex(), 0, false);
    setOpenInstruments([nextInst]);
    setFocusedInstanceId(nextInst.instanceId);
    setTopology(preset.topology);
    setParallelBusMix(preset.parallelBusMix);

    const newChain = preset.chain.map((c) =>
      buildNodeFromPlugin(c.pluginId, c.bus, c.params, c.mix)
    );
    setChain(newChain);
    setOpenFxWindows([]);
    setSelectedNodeId(newChain[0]?.instanceId ?? null);

    const nextModRoutes: ModulationRoute[] = preset.modRoutes.map((mr, idx) => ({
      id: `mod-${preset.id}-${idx}`,
      source: mr.source,
      targetNodeId:
        mr.targetIndex === 'instrument'
          ? 'instrument'
          : newChain[mr.targetIndex]?.instanceId ?? 'instrument',
      targetParam: mr.targetParam,
      depth: mr.depth,
      enabled: true,
    }));
    setModRoutes(nextModRoutes);

    if (audioActive) {
      window.setTimeout(() => {
        void polyGridAudio.playPreviewChord((octave + 1) * 12);
      }, 30);
    }
  };

  const handleExportPatch = () => {
    const payload = {
      portal: 'PolyGrid',
      exportedAt: new Date().toISOString(),
      instruments: openInstruments,
      routing: {
        topology,
        parallelBusMix,
        fxChain: chain,
      },
      modulation: {
        sources: modSources,
        routes: modRoutes,
      },
      controllerProfile,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polygrid-${activeInstrument.id}-patch.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice(`Exported ${activeInstrument.name} patch`);
    window.setTimeout(() => setExportNotice(null), 2800);
  };

  const filteredInstruments = useMemo(() => {
    return VST3_INSTRUMENTS.filter((inst) => {
      const matchesCat = categoryFilter === 'All' || inst.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        q === '' ||
        inst.name.toLowerCase().includes(q) ||
        inst.vendor.toLowerCase().includes(q) ||
        inst.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [categoryFilter, searchQuery]);

  const floatingInstrumentWindows = openInstruments.filter((inst) => inst.windowOpen);

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-[#1E2430] bg-[#0E1117] px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-30">
        <a
          href="#instruments"
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
        >
          PolyGrid
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <a
            href="#instruments"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Instruments
          </a>
          <a
            href="#signal-path"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Signal Path
          </a>
          <a
            href="#fx-rack"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            FX Rack
          </a>
          <a
            href="#presets"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Presets
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleExportPatch}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Patch</span>
          </button>
        </div>
      </header>

      {/* Top Studio Transport, WAV Recorder (1/3/10/20m), MIDI/USB & Oscilloscope Strip */}
      <div
        id="presets"
        className="border-b border-[#1A1F2A] bg-[#101319] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              if (!audioActive) {
                await activateAudio();
                void polyGridAudio.playPreviewChord((octave + 1) * 12);
              } else {
                polyGridAudio.panicAllNotesOff();
                setHeldCubeIds([]);
                setOpenInstruments((prev) => prev.map((o) => ({ ...o, hold: false })));
              }
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
              audioActive
                ? 'border-cyan-500/50 bg-[#12202B] text-cyan-300'
                : 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            {audioActive ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{audioActive ? 'Audio Ready · Panic' : 'Start Audio Engine'}</span>
          </button>

          {/* Master Stereo WAV Recorder with 1, 3, 10, 20 min options + beep */}
          <MasterRecorderBar
            durationMinutes={recDurationMins}
            isRecording={isRecording}
            elapsedSec={recElapsedSec}
            targetSec={recTargetSec}
            recordedBlob={recordedBlob}
            completedNotice={recCompletedNotice}
            onSelectDuration={(m) => {
              setRecDurationMins(m);
              setRecTargetSec(m * 60);
              setRecCompletedNotice(false);
            }}
            onToggleRecord={() => void handleToggleRecording()}
            onSaveWav={handleSaveWav}
            onTestBeep={() => void polyGridAudio.playCompletionBeep()}
          />

          {/* Hardware MIDI / USB Toggle */}
          <button
            type="button"
            onClick={() => setShowHardwareDrawer((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
              showHardwareDrawer || midiConnected || usbDevices.length > 0
                ? 'border-cyan-500/50 bg-[#12202B] text-cyan-300'
                : 'border-[#252C3B] bg-[#0B0D11] text-slate-300 hover:text-white'
            }`}
          >
            <Cable className="w-3.5 h-3.5" />
            <span>
              MIDI / USB ({midiDevices.filter((d) => d.type === 'input').length + usbDevices.length})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 ml-auto">
          {exportNotice && (
            <span className="text-xs text-cyan-300 font-medium">{exportNotice}</span>
          )}

          {/* Factory Patch Selector */}
          <select
            id="preset-select"
            aria-label="Factory Patch"
            value={activePresetId}
            onChange={(e) => {
              const found = FACTORY_PATCHES.find((p) => p.id === e.target.value);
              if (found) void handleLoadPreset(found);
            }}
            className="bg-[#0B0D11] border border-[#232936] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          >
            {FACTORY_PATCHES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {/* BPM Stepper */}
          <div className="flex items-center gap-1.5 bg-[#0B0D11] border border-[#232936] rounded px-2 py-1">
            <button
              type="button"
              onClick={() => setBpm((b) => Math.max(40, b - 2))}
              className="text-slate-400 hover:text-white p-0.5"
              aria-label="Decrease BPM"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono text-xs text-slate-200 tabular-nums px-1">
              {bpm} BPM
            </span>
            <button
              type="button"
              onClick={() => setBpm((b) => Math.min(220, b + 2))}
              className="text-slate-400 hover:text-white p-0.5"
              aria-label="Increase BPM"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Master Gain Control (Brushed Aluminum Fader) */}
          <div className="w-[176px]">
            <HardwareSlider
              midiId="master.volume"
              label="Master"
              min={0}
              max={1}
              step={0.02}
              value={masterVol}
              displayText={peakDb <= -59 ? '-∞ dB' : `${peakDb.toFixed(1)} dB`}
              onChange={(v) => {
                setMasterVol(v);
                polyGridAudio.setMasterVolume(v);
              }}
            />
          </div>

          <SignalScopeCanvas audioActive={audioActive} onMeterUpdate={setPeakDb} />
        </div>
      </div>

      {/* Collapsible MIDI & USB Hardware Routing Drawer */}
      {showHardwareDrawer && (
        <MidiUsbPanel
          midiSupported={midiUsbManager.isMidiSupported()}
          usbSupported={midiUsbManager.isUsbSupported()}
          midiConnected={midiConnected}
          midiError={midiError}
          usbError={usbError}
          midiDevices={midiDevices}
          usbDevices={usbDevices}
          activeMidiInputId={activeMidiInputId}
          midiLogs={midiLogs}
          onConnectMidi={() => void handleConnectMidi()}
          onSelectMidiInput={(id) => {
            setActiveMidiInputId(id);
            midiUsbManager.setActiveInput(id);
          }}
          onSendMidiTest={() => {
            midiUsbManager.sendMidiTestNote(60, 1);
          }}
          onPairUsb={() => void handlePairUsb()}
          onClose={() => setShowHardwareDrawer(false)}
        />
      )}

      {/* Main 3-Column Desktop Studio Workspace */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row gap-4 items-start">
        {/* Left Sidebar: Grid Auto-Play & Akai APC Mini / MPD 218 Controller Options */}
        <LeftControllerSidebar
          autoPlayActive={autoPlayActive}
          autoPlayMode={autoPlayMode}
          autoPlayRate={autoPlayRate}
          bpm={bpm}
          autoPlaySlotIndex={autoPlaySlotIndex}
          soloCount={soloedIds.length}
          muteCount={mutedIds.length}
          playableGridCount={playableGridInstruments.length}
          controllerProfile={controllerProfile}
          padMode={padMode}
          midiConnected={midiConnected}
          midiDevices={midiDevices}
          usbDevices={usbDevices}
          lastHardwareLabel={lastHardwareLabel}
          onToggleAutoPlay={() => {
            if (!autoPlayActive) {
              void activateAudio();
            }
            setAutoPlayActive((a) => !a);
          }}
          onChangeAutoPlayMode={setAutoPlayMode}
          onChangeAutoPlayRate={setAutoPlayRate}
          onChangeBpm={setBpm}
          onClearSoloMute={() => {
            setSoloedIds([]);
            setMutedIds([]);
          }}
          onSelectController={setControllerProfile}
          onChangePadMode={setPadMode}
          onConnectMidi={() => void handleConnectMidi()}
          onPairUsb={() => void handlePairUsb()}
          onOpenHardwareDrawer={() => setShowHardwareDrawer(true)}
        />

        {/* Center Primary Stage */}
        <div className="flex-1 min-w-0 w-full space-y-4">
          {/* 24 Selected VST3 Instrument Grid Cubes */}
          <section
            id="instruments"
            className="border border-[#1F2430] rounded-lg bg-[#101319] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#1F2430] bg-[#131720] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-base font-semibold text-slate-100">
                  24 VST3 Instrument Grid
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Click to load, + Layer to stack multiple instruments together, or Popout to keep windows open
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B0D11] border border-[#202634] overflow-x-auto">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === cat
                          ? 'bg-[#1D2330] text-amber-400'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter instruments..."
                    className="bg-[#0B0D11] border border-[#232936] rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 w-40 focus:outline-none focus:border-amber-500"
                    aria-label="Filter VST3 instruments"
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5">
              {filteredInstruments.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm text-slate-300">
                    No VST3 instruments match "{searchQuery}".
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('All');
                      setSearchQuery('');
                    }}
                    className="px-3 py-1.5 rounded bg-[#181E29] text-xs font-medium text-amber-400 border border-[#283142]"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5">
                  {filteredInstruments.map((inst) => {
                    const isFocused = inst.id === activeInstrument.id;
                    const isLayered = openInstruments.some(
                      (o) => o.instrumentId === inst.id && o.armed && !o.muted
                    );
                    const isAutoActive =
                      autoPlayActive && autoPlaySlotIndex === inst.slotIndex;
                    const isSolo = soloedIds.includes(inst.id);
                    const isMuted = mutedIds.includes(inst.id);
                    const isHeld = heldCubeIds.includes(inst.id);
                    const isDimmedBySolo = soloedIds.length > 0 && !isSolo;

                    return (
                      <div
                        key={inst.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleSelectInstrument(inst, true, false)}
                        onDoubleClick={() => void handlePopoutInstrumentCube(inst)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleSelectInstrument(inst, true, false);
                          }
                        }}
                        className={`group relative aspect-square rounded-md border overflow-hidden cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                          isHeld
                            ? 'border-[#FF6A00] ring-2 ring-[#FF6A00]/55 bg-[#1B1712]'
                            : isAutoActive
                            ? 'border-amber-400 ring-2 ring-amber-400/50 bg-[#1A1E28]'
                            : isSolo
                            ? 'border-amber-500 bg-[#181B22]'
                            : isFocused
                            ? 'border-amber-500 ring-1 ring-amber-500/40 bg-[#151923]'
                            : isLayered
                            ? 'border-cyan-500/70 bg-[#121B26]'
                            : 'border-[#222836] bg-[#0E1117] hover:border-[#394357]'
                        } ${isMuted || isDimmedBySolo ? 'opacity-45' : 'opacity-100'}`}
                      >
                        <InstrumentThumbnail instrument={inst} />

                        {/* Top Bar: Slot Number + Hover Layer/Popout/Audition */}
                        <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
                          <span className="font-mono text-[10px] font-semibold text-slate-200 bg-[#0B0D11]/85 px-1.5 py-0.5 rounded border border-[#262E3E] tabular-nums pointer-events-auto">
                            {String(inst.slotIndex).padStart(2, '0')}
                          </span>

                          <div className="flex items-center gap-1 pointer-events-auto">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleSelectInstrument(inst, true, true);
                              }}
                              title={`Layer ${inst.name} with open instruments`}
                              className="p-1 rounded border bg-[#0B0D11]/85 text-cyan-300 border-[#283040] opacity-0 group-hover:opacity-100 hover:border-cyan-400 transition-opacity"
                            >
                              <Layers className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePopoutInstrumentCube(inst);
                              }}
                              title={`Pop out persistent window for ${inst.name}`}
                              className="p-1 rounded border bg-[#0B0D11]/85 text-slate-200 border-[#283040] opacity-0 group-hover:opacity-100 hover:text-amber-300 transition-opacity"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleSelectInstrument(inst, true, false);
                              }}
                              title={`Audition ${inst.name}`}
                              className={`p-1 rounded border transition-opacity ${
                                isFocused
                                  ? 'bg-amber-500 text-slate-950 border-amber-400 opacity-100'
                                  : 'bg-[#0B0D11]/85 text-slate-300 border-[#283040] opacity-0 group-hover:opacity-100 hover:text-amber-400'
                              }`}
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                            </button>
                          </div>
                        </div>

                        {/* Vertical Side Strip: Hold (H), Solo (S), Mute (M) */}
                        <div className="absolute right-1.5 top-8 flex flex-col gap-1 pointer-events-auto z-10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleGridHold(inst);
                            }}
                            title={isHeld ? `Release Hold on ${inst.name}` : `Hold ${inst.name}`}
                            aria-pressed={isHeld}
                            className={`w-5 h-5 flex items-center justify-center rounded border font-mono text-[10px] font-bold transition-colors ${
                              isHeld
                                ? 'bg-[#FF6A00] text-slate-950 border-amber-300 shadow-[0_0_8px_rgba(255,106,0,0.6)]'
                                : 'bg-[#0B0D11]/85 text-slate-300 border-[#262E3E] hover:text-amber-300 hover:border-amber-500/60'
                            }`}
                          >
                            H
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleGridSolo(inst.id);
                            }}
                            title={`Solo ${inst.name}`}
                            aria-pressed={isSolo}
                            className={`w-5 h-5 flex items-center justify-center rounded border font-mono text-[10px] font-bold transition-colors ${
                              isSolo
                                ? 'bg-amber-500 text-slate-950 border-amber-300'
                                : 'bg-[#0B0D11]/85 text-slate-400 border-[#262E3E] hover:text-amber-300'
                            }`}
                          >
                            S
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleGridMute(inst.id);
                            }}
                            title={`Mute ${inst.name}`}
                            aria-pressed={isMuted}
                            className={`w-5 h-5 flex items-center justify-center rounded border font-mono text-[10px] font-bold transition-colors ${
                              isMuted
                                ? 'bg-rose-600 text-white border-rose-400'
                                : 'bg-[#0B0D11]/85 text-slate-400 border-[#262E3E] hover:text-rose-300'
                            }`}
                          >
                            M
                          </button>
                        </div>

                        {/* Bottom Scrim Metadata (Zero-Pill) */}
                        <div className="absolute inset-x-0 bottom-0 p-2 pr-7 pointer-events-none">
                          <div
                            className={`text-xs font-semibold truncate ${
                              isHeld
                                ? 'text-amber-300'
                                : isFocused
                                ? 'text-amber-300'
                                : isLayered
                                ? 'text-cyan-300'
                                : 'text-slate-100'
                            }`}
                          >
                            {inst.name}
                          </div>
                          <div className="text-[10px] text-slate-300/85 truncate mt-0.5">
                            {inst.category} · {isHeld ? 'Hold' : isLayered ? 'Layered' : inst.voicesLabel}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Real-Time Modular Signal Routing Engine */}
          <ModularSignalRouter
            activeInstrument={activeInstrument}
            chain={chain}
            topology={topology}
            parallelBusMix={parallelBusMix}
            selectedNodeId={selectedNodeId}
            modSources={modSources}
            modRoutes={modRoutes}
            modValues={modValues}
            audioActive={audioActive}
            onSelectNode={setSelectedNodeId}
            onSetTopology={setTopology}
            onSetParallelMix={(mix) => {
              setParallelBusMix(mix);
              polyGridAudio.updateParallelMix(mix);
            }}
            onInsertFx={handleInsertFx}
            onReorderFx={handleReorderFx}
            onRemoveFx={handleRemoveFx}
            onToggleBypass={handleToggleBypass}
            onToggleBus={handleToggleBus}
            onUpdateFxParam={handleUpdateFxParam}
            onUpdateFxMix={handleUpdateFxMix}
            onPopoutFx={handlePopoutFx}
            onUpdateModSource={(id, patch) =>
              setModSources((prev) => ({
                ...prev,
                [id]: { ...prev[id], ...patch },
              }))
            }
            onAddModRoute={(route) =>
              setModRoutes((prev) => [
                ...prev,
                { ...route, id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
              ])
            }
            onUpdateModRoute={(id, patch) =>
              setModRoutes((prev) =>
                prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
              )
            }
            onRemoveModRoute={(id) =>
              setModRoutes((prev) => prev.filter((r) => r.id !== id))
            }
          />

          {/* Interactive Keyboard & 16-Step Sequencer */}
          <PerformanceKeyboard
            octave={octave}
            bpm={bpm}
            sequencerRunning={sequencerRunning}
            currentStep={currentStep}
            stepPattern={stepPattern}
            onChangeOctave={setOctave}
            onToggleSequencer={() => setSequencerRunning((r) => !r)}
            onToggleStep={(idx) =>
              setStepPattern((prev) =>
                prev.map((v, i) => (i === idx ? (v >= 0 ? -1 : [0, 4, 7, 11, 12][idx % 5]) : v))
              )
            }
            onAudioActivated={() => void activateAudio()}
          />
        </div>

        {/* Right Secondary Side Panel: Active Layered Instruments + 10 Drag-and-Drop FX Slots */}
        <FxSidePanel
          activeInstrument={activeInstrument}
          activeInstance={activeInstance}
          openInstruments={openInstruments}
          chain={chain}
          topology={topology}
          onUpdateInstrumentParam={handleUpdateFocusedParam}
          onFocusInstrumentInstance={(id) => setFocusedInstanceId(id)}
          onToggleInstrumentWindow={(id) => {
            setOpenInstruments((prev) =>
              prev.map((o) =>
                o.instanceId === id
                  ? {
                      ...o,
                      windowOpen: !o.windowOpen,
                      minimized: false,
                      pinned: true,
                      zIndex: nextZIndex(),
                    }
                  : o
              )
            );
          }}
          onToggleInstrumentMute={(id) => {
            setOpenInstruments((prev) =>
              prev.map((o) => (o.instanceId === id ? { ...o, muted: !o.muted } : o))
            );
          }}
          onToggleInstrumentHold={(id) => {
            setOpenInstruments((prev) =>
              prev.map((o) => {
                if (o.instanceId !== id) return o;
                const nextHold = !o.hold;
                if (!nextHold) {
                  polyGridAudio.releaseHeldVoicesForInstance(id);
                }
                return { ...o, hold: nextHold };
              })
            );
          }}
          onRemoveInstrumentInstance={(id) => {
            setOpenInstruments((prev) => {
              if (prev.length <= 1) return prev;
              const next = prev.filter((o) => o.instanceId !== id);
              if (focusedInstanceId === id && next[0]) {
                setFocusedInstanceId(next[0].instanceId);
              }
              return next;
            });
          }}
          onInsertFx={handleInsertFx}
          onSelectChainNode={(id) => setSelectedNodeId(id)}
          onPopoutFx={handlePopoutFx}
          onAuditionNote={() => {
            void activateAudio().then(() =>
              polyGridAudio.playPreviewChord((octave + 1) * 12)
            );
          }}
        />
      </main>

      {/* Persistent Floating Popout Instrument Windows (Multiple Open & Sounding Together) */}
      {floatingInstrumentWindows.map((inst) => {
        const def = VST3_INSTRUMENTS.find((d) => d.id === inst.instrumentId);
        if (!def) return null;
        return (
          <InstrumentPopoutWindow
            key={inst.instanceId}
            instance={inst}
            instrument={def}
            onBringToFront={() => {
              const z = nextZIndex();
              setFocusedInstanceId(inst.instanceId);
              setOpenInstruments((prev) =>
                prev.map((o) => (o.instanceId === inst.instanceId ? { ...o, zIndex: z } : o))
              );
            }}
            onMove={(x, y) => {
              setOpenInstruments((prev) =>
                prev.map((o) => (o.instanceId === inst.instanceId ? { ...o, x, y } : o))
              );
            }}
            onTogglePin={() => {
              setOpenInstruments((prev) =>
                prev.map((o) =>
                  o.instanceId === inst.instanceId ? { ...o, pinned: !o.pinned } : o
                )
              );
            }}
            onToggleMinimize={() => {
              setOpenInstruments((prev) =>
                prev.map((o) =>
                  o.instanceId === inst.instanceId ? { ...o, minimized: !o.minimized } : o
                )
              );
            }}
            onClose={() => {
              setOpenInstruments((prev) =>
                prev.map((o) =>
                  o.instanceId === inst.instanceId ? { ...o, windowOpen: false } : o
                )
              );
            }}
            onUpdateInstance={(patch) => {
              if (patch.hold === false) {
                polyGridAudio.releaseHeldVoicesForInstance(inst.instanceId);
              }
              setOpenInstruments((prev) =>
                prev.map((o) => (o.instanceId === inst.instanceId ? { ...o, ...patch } : o))
              );
            }}
            onUpdateParam={(key, val) => {
              setOpenInstruments((prev) =>
                prev.map((o) => {
                  if (o.instanceId !== inst.instanceId) return o;
                  const nextOverrides = { ...o.overrides, [key]: val };
                  polyGridAudio.updateSingleInstanceParams(o.instanceId, nextOverrides);
                  return { ...o, overrides: nextOverrides };
                })
              );
            }}
            onAudition={() => {
              void activateAudio().then(() =>
                polyGridAudio.playPreviewChord((octave + 1) * 12, inst.instanceId)
              );
            }}
          />
        );
      })}

      {/* Persistent Floating Popout FX Plugin Windows */}
      {openFxWindows.map((win) => {
        const node = chain.find((n) => n.instanceId === win.nodeInstanceId);
        if (!node) return null;
        return (
          <FxPopoutWindow
            key={win.nodeInstanceId}
            winState={win}
            node={node}
            topology={topology}
            modRoutes={modRoutes}
            onBringToFront={() => {
              const z = nextZIndex();
              setOpenFxWindows((prev) =>
                prev.map((w) =>
                  w.nodeInstanceId === win.nodeInstanceId ? { ...w, zIndex: z } : w
                )
              );
            }}
            onMove={(x, y) => {
              setOpenFxWindows((prev) =>
                prev.map((w) =>
                  w.nodeInstanceId === win.nodeInstanceId ? { ...w, x, y } : w
                )
              );
            }}
            onTogglePin={() => {
              setOpenFxWindows((prev) =>
                prev.map((w) =>
                  w.nodeInstanceId === win.nodeInstanceId ? { ...w, pinned: !w.pinned } : w
                )
              );
            }}
            onToggleMinimize={() => {
              setOpenFxWindows((prev) =>
                prev.map((w) =>
                  w.nodeInstanceId === win.nodeInstanceId
                    ? { ...w, minimized: !w.minimized }
                    : w
                )
              );
            }}
            onClose={() => {
              setOpenFxWindows((prev) =>
                prev.filter((w) => w.nodeInstanceId !== win.nodeInstanceId)
              );
            }}
            onToggleBypass={() => handleToggleBypass(node.instanceId)}
            onToggleBus={() => handleToggleBus(node.instanceId)}
            onUpdateParam={(k, v) => handleUpdateFxParam(node.instanceId, k, v)}
            onUpdateMix={(m) => handleUpdateFxMix(node.instanceId, m)}
          />
        );
      })}
    </div>
  );
}

export default function App() {
  return (
    <MidiLearnProvider>
      <PolyGridWorkspace />
    </MidiLearnProvider>
  );
}
