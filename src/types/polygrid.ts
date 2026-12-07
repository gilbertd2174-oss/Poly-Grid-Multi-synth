export type InstrumentCategory =
  | 'Analog Synth'
  | 'Wavetable & FM'
  | 'Keys & Organs'
  | 'Strings & Acoustic'
  | 'Drums & Perc';

export type SynthesisType =
  | 'subtractive'
  | 'fm'
  | 'additive'
  | 'electric-piano'
  | 'pluck'
  | 'drum-kit'
  | 'pad-ensemble';

export interface SynthesisRecipe {
  engine: SynthesisType;
  waveformA: OscillatorType;
  waveformB: OscillatorType;
  detuneCents: number;
  subMix: number;
  fmRatio: number;
  fmIndex: number;
  cutoffHz: number;
  resonance: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  noiseBurst: number;
  polyphony: number;
}

export interface VstInstrument {
  id: string;
  slotIndex: number;
  name: string;
  vendor: string;
  category: InstrumentCategory;
  format: 'VST3';
  voicesLabel: string;
  summary: string;
  imageUrl?: string;
  svgArtId: string;
  accentHex: string;
  recipe: SynthesisRecipe;
}

export type FxPluginId =
  | 'parametric-eq'
  | 'tape-sat'
  | 'bbd-chorus'
  | 'opto-comp'
  | 'tape-delay'
  | 'hall-reverb'
  | 'sv-filter'
  | 'stereo-phaser'
  | 'bit-decimator'
  | 'haas-widener';

export interface FxParameterDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: string;
}

export interface FxPluginDef {
  id: FxPluginId;
  name: string;
  vendor: string;
  category: 'Dynamics' | 'Time & Space' | 'Tone & Filter' | 'Modulation' | 'Color';
  shortCode: string;
  description: string;
  accentHex: string;
  params: FxParameterDef[];
}

export type SignalBusAssignment = 'main' | 'parallel';
export type RoutingTopology = 'series' | 'parallel-split';

export interface RoutedFxNode {
  instanceId: string;
  pluginId: FxPluginId;
  bypassed: boolean;
  bus: SignalBusAssignment;
  mix: number; // 0 to 1
  params: Record<string, number>;
}

export type ModulationSourceId = 'lfo1' | 'lfo2' | 'env';

export interface ModulationSourceState {
  id: ModulationSourceId;
  label: string;
  rateHz: number;
  shape: 'sine' | 'triangle' | 'square' | 'sawtooth';
  currentValue: number;
}

export interface ModulationRoute {
  id: string;
  source: ModulationSourceId;
  targetNodeId: 'instrument' | string;
  targetParam: string;
  depth: number;
  enabled: boolean;
}

export interface InstrumentOverrideParams {
  cutoffHz: number;
  resonance: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  detuneCents: number;
  subMix: number;
}

export interface OpenInstrumentInstance {
  instanceId: string;
  instrumentId: string;
  armed: boolean;
  muted: boolean;
  hold: boolean;
  gain: number; // 0..1.2
  transpose: number; // -24..+24 semitones
  midiChannel: number; // 0 = Omni (All), 1..16
  overrides: InstrumentOverrideParams;
  windowOpen: boolean;
  pinned: boolean;
  minimized: boolean;
  x: number;
  y: number;
  zIndex: number;
}

export interface OpenFxWindowState {
  nodeInstanceId: string;
  pinned: boolean;
  minimized: boolean;
  x: number;
  y: number;
  zIndex: number;
}

export type RecorderDurationMinutes = 1 | 3 | 10 | 20;

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  type: 'input' | 'output';
  state: string;
}

export interface UsbDeviceInfo {
  id: string;
  productName: string;
  manufacturerName: string;
  vendorId: number;
  productId: number;
  opened: boolean;
}

export interface MidiEventEntry {
  id: string;
  timestamp: string;
  kind: 'Note On' | 'Note Off' | 'CC' | 'Pitch Bend';
  channel: number;
  data1: number;
  data2: number;
  sourceName: string;
}

export interface PresetPatch {
  id: string;
  name: string;
  category: string;
  instrumentId: string;
  topology: RoutingTopology;
  parallelBusMix: number;
  chain: Array<{
    pluginId: FxPluginId;
    bus: SignalBusAssignment;
    mix: number;
    params: Record<string, number>;
  }>;
  modRoutes: Array<{
    source: ModulationSourceId;
    targetIndex: 'instrument' | number;
    targetParam: string;
    depth: number;
  }>;
}
