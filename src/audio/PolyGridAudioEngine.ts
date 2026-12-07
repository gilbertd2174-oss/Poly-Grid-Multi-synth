import {
  InstrumentOverrideParams,
  ModulationRoute,
  ModulationSourceId,
  ModulationSourceState,
  OpenInstrumentInstance,
  RecorderDurationMinutes,
  RoutedFxNode,
  RoutingTopology,
  VstInstrument,
} from '../types/polygrid';
import { encodeStereoWav } from './WavEncoder';

interface ActiveVoice {
  note: number;
  instanceId: string;
  stop: (immediate?: boolean) => void;
  filterNodes: BiquadFilterNode[];
  oscillators: OscillatorNode[];
  baseFreq: number;
}

interface BuiltFxInstance {
  instanceId: string;
  pluginId: string;
  input: GainNode;
  output: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  bypassed: boolean;
  updateParam: (key: string, value: number) => void;
  updateMix: (mix: number, bypassed: boolean) => void;
  dispose: () => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createSaturationCurve(driveDb: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = Math.pow(10, driveDb / 20) * 2.2;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createBitcrushCurve(bits: number): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const step = Math.pow(0.5, Math.max(2, Math.min(16, bits)) - 1);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = step * Math.floor(x / step + 0.5);
  }
  return curve;
}

function createReverbImpulse(
  ctx: AudioContext,
  decaySec: number,
  dampingHz: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * Math.min(6, Math.max(0.3, decaySec))));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const dampRatio = Math.max(0.15, Math.min(0.99, dampingHz / 12000));

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.2);
      const white = Math.random() * 2 - 1;
      lp = lp + dampRatio * (white - lp);
      channelData[i] = lp * env * 0.65;
    }
  }
  return impulse;
}

export class PolyGridAudioEngine {
  private ctx: AudioContext | null = null;
  private instrumentBus: GainNode | null = null;
  private mainSumBus: GainNode | null = null;
  private parallelSendBus: GainNode | null = null;
  private parallelReturnGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recorderTap: ScriptProcessorNode | null = null;
  private recorderSink: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeVoices = new Map<number, ActiveVoice[]>();
  private heldCubes = new Map<string, { gainNode: GainNode; stop: () => void }>();
  private builtFxMap = new Map<string, BuiltFxInstance>();

  private instrumentCatalog = new Map<string, VstInstrument>();
  private instrumentInstances: OpenInstrumentInstance[] = [];
  private focusedInstanceId: string | null = null;

  private currentTopology: RoutingTopology = 'series';
  private parallelBusMix = 0.65;
  private masterVolume = 0.8;
  private pitchBendSemitones = 0;

  // Master WAV Recorder State
  private isRecording = false;
  private recordLeftChunks: Float32Array[] = [];
  private recordRightChunks: Float32Array[] = [];
  private recordedSampleCount = 0;
  private targetRecordSamples = 0;
  private lastRecordedBlob: Blob | null = null;
  private onRecordAutoComplete: ((blob: Blob, durationSec: number) => void) | null = null;

  private modSources: Record<ModulationSourceId, ModulationSourceState> = {
    lfo1: { id: 'lfo1', label: 'LFO 1', rateHz: 0.45, shape: 'sine', currentValue: 0 },
    lfo2: { id: 'lfo2', label: 'LFO 2', rateHz: 1.6, shape: 'triangle', currentValue: 0 },
    env: { id: 'env', label: 'Audio Env', rateHz: 0, shape: 'sine', currentValue: 0 },
  };
  private modRoutes: ModulationRoute[] = [];
  private routedChain: RoutedFxNode[] = [];
  private modRafId: number | null = null;
  private lastModTime = performance.now();
  private lfoPhases: Record<'lfo1' | 'lfo2', number> = { lfo1: 0, lfo2: 0 };
  private envelopeLevel = 0;
  private lastTriggerTimestamp = 0;

  private timeDomainData = new Uint8Array(256);
  private freqDomainData = new Uint8Array(128);

  public isInitialized(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.instrumentBus = this.ctx.createGain();
      this.instrumentBus.gain.value = 0.72;

      this.mainSumBus = this.ctx.createGain();
      this.mainSumBus.gain.value = 1;

      this.parallelSendBus = this.ctx.createGain();
      this.parallelSendBus.gain.value = 1;

      this.parallelReturnGain = this.ctx.createGain();
      this.parallelReturnGain.gain.value = this.parallelBusMix;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -2;
      this.masterLimiter.knee.value = 4;
      this.masterLimiter.ratio.value = 12;
      this.masterLimiter.attack.value = 0.002;
      this.masterLimiter.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;
      this.timeDomainData = new Uint8Array(this.analyser.frequencyBinCount);
      this.freqDomainData = new Uint8Array(this.analyser.frequencyBinCount);

      // Stereo PCM Recorder Tap (post-limiter, pre-speakers)
      this.recorderTap = this.ctx.createScriptProcessor(4096, 2, 2);
      this.recorderSink = this.ctx.createGain();
      this.recorderSink.gain.value = 0;

      this.recorderTap.onaudioprocess = (ev: AudioProcessingEvent) => {
        if (!this.isRecording) return;
        const inL = ev.inputBuffer.getChannelData(0);
        const inR =
          ev.inputBuffer.numberOfChannels > 1
            ? ev.inputBuffer.getChannelData(1)
            : inL;

        const remaining = this.targetRecordSamples - this.recordedSampleCount;
        if (remaining <= 0) {
          this.finishRecordingInternal(true);
          return;
        }

        const take = Math.min(inL.length, remaining);
        this.recordLeftChunks.push(new Float32Array(inL.subarray(0, take)));
        this.recordRightChunks.push(new Float32Array(inR.subarray(0, take)));
        this.recordedSampleCount += take;

        if (this.recordedSampleCount >= this.targetRecordSamples) {
          this.finishRecordingInternal(true);
        }
      };

      this.mainSumBus.connect(this.masterGain);
      this.parallelReturnGain.connect(this.masterGain);
      this.masterGain.connect(this.masterLimiter);
      this.masterLimiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.masterLimiter.connect(this.recorderTap);
      this.recorderTap.connect(this.recorderSink);
      this.recorderSink.connect(this.ctx.destination);

      // Build reusable white noise buffer
      const noiseLen = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.rebuildSignalGraph(this.routedChain, this.currentTopology, this.parallelBusMix);
      this.startModulationLoop();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  public async startRecording(
    durationMinutes: RecorderDurationMinutes,
    onComplete: (blob: Blob, durationSec: number) => void
  ): Promise<void> {
    const ctx = await this.ensureContext();
    this.recordLeftChunks = [];
    this.recordRightChunks = [];
    this.recordedSampleCount = 0;
    this.targetRecordSamples = Math.floor(durationMinutes * 60 * ctx.sampleRate);
    this.onRecordAutoComplete = onComplete;
    this.isRecording = true;
  }

  public stopRecording(): { blob: Blob | null; durationSec: number } {
    return this.finishRecordingInternal(false);
  }

  private finishRecordingInternal(playBeep: boolean): { blob: Blob | null; durationSec: number } {
    if (!this.isRecording) {
      return { blob: this.lastRecordedBlob, durationSec: 0 };
    }
    this.isRecording = false;
    const sampleRate = this.getSampleRate();
    const durationSec = this.recordedSampleCount / sampleRate;
    const blob =
      this.recordedSampleCount > 0
        ? encodeStereoWav(this.recordLeftChunks, this.recordRightChunks, sampleRate)
        : null;

    if (blob) {
      this.lastRecordedBlob = blob;
    }

    if (playBeep) {
      void this.playCompletionBeep();
    }

    const cb = this.onRecordAutoComplete;
    this.onRecordAutoComplete = null;
    if (blob && cb) {
      cb(blob, durationSec);
    }

    return { blob, durationSec };
  }

  public async playCompletionBeep(): Promise<void> {
    const ctx = await this.ensureContext();
    const now = ctx.currentTime;
    const tones = [880, 1174.66, 1318.51];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.linearRampToValueAtTime(0.22, now + i * 0.14 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.22);
      osc.connect(gain);
      // Connect directly to destination so completion beep never enters recorder tap
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.24);
    });
  }

  public getRecorderProgress(): {
    isRecording: boolean;
    elapsedSec: number;
    targetSec: number;
  } {
    const sr = this.getSampleRate();
    return {
      isRecording: this.isRecording,
      elapsedSec: this.recordedSampleCount / sr,
      targetSec: this.targetRecordSamples / sr,
    };
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1.2, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setInstrumentInstances(
    instances: OpenInstrumentInstance[],
    catalog: VstInstrument[],
    focusedInstanceId: string | null
  ): void {
    this.instrumentInstances = instances;
    this.focusedInstanceId = focusedInstanceId;
    catalog.forEach((inst) => this.instrumentCatalog.set(inst.id, inst));

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    instances.forEach((instState) => {
      this.activeVoices.forEach((voices) => {
        voices.forEach((voice) => {
          if (voice.instanceId === instState.instanceId) {
            voice.filterNodes.forEach((f) => {
              f.frequency.setTargetAtTime(instState.overrides.cutoffHz, now, 0.02);
              f.Q.setTargetAtTime(instState.overrides.resonance, now, 0.02);
            });
          }
        });
      });
    });
  }

  public updateSingleInstanceParams(
    instanceId: string,
    overrides: InstrumentOverrideParams
  ): void {
    const inst = this.instrumentInstances.find((i) => i.instanceId === instanceId);
    if (inst) {
      inst.overrides = overrides;
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.activeVoices.forEach((voices) => {
      voices.forEach((voice) => {
        if (voice.instanceId === instanceId) {
          voice.filterNodes.forEach((f) => {
            f.frequency.setTargetAtTime(overrides.cutoffHz, now, 0.02);
            f.Q.setTargetAtTime(overrides.resonance, now, 0.02);
          });
        }
      });
    });
  }

  public setPitchBend(normalized: number): void {
    this.pitchBendSemitones = Math.max(-2, Math.min(2, normalized * 2));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bendCents = this.pitchBendSemitones * 100;
    this.activeVoices.forEach((voices) => {
      voices.forEach((v) => {
        v.oscillators.forEach((osc) => {
          osc.detune.setTargetAtTime(bendCents, now, 0.015);
        });
      });
    });
  }

  public setModulationConfig(
    sources: Record<ModulationSourceId, ModulationSourceState>,
    routes: ModulationRoute[]
  ): void {
    this.modSources = sources;
    this.modRoutes = routes;
  }

  public getModSourceValues(): Record<ModulationSourceId, number> {
    return {
      lfo1: this.modSources.lfo1.currentValue,
      lfo2: this.modSources.lfo2.currentValue,
      env: this.modSources.env.currentValue,
    };
  }

  private evaluateWave(phase: number, shape: ModulationSourceState['shape']): number {
    const p = phase % 1;
    switch (shape) {
      case 'sine':
        return Math.sin(p * Math.PI * 2);
      case 'triangle':
        return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25));
      case 'square':
        return p < 0.5 ? 1 : -1;
      case 'sawtooth':
        return 2 * p - 1;
    }
  }

  private startModulationLoop(): void {
    if (this.modRafId !== null) return;
    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - this.lastModTime) / 1000);
      this.lastModTime = nowMs;

      this.lfoPhases.lfo1 = (this.lfoPhases.lfo1 + dt * this.modSources.lfo1.rateHz) % 1;
      this.lfoPhases.lfo2 = (this.lfoPhases.lfo2 + dt * this.modSources.lfo2.rateHz) % 1;

      this.modSources.lfo1.currentValue = this.evaluateWave(
        this.lfoPhases.lfo1,
        this.modSources.lfo1.shape
      );
      this.modSources.lfo2.currentValue = this.evaluateWave(
        this.lfoPhases.lfo2,
        this.modSources.lfo2.shape
      );

      const sinceTrigger = (nowMs - this.lastTriggerTimestamp) / 1000;
      const targetEnv =
        this.activeVoices.size > 0
          ? Math.max(0.25, Math.exp(-sinceTrigger * 2.2))
          : Math.exp(-sinceTrigger * 3.5);
      this.envelopeLevel += (targetEnv - this.envelopeLevel) * 0.18;
      this.modSources.env.currentValue = Math.min(1, Math.max(0, this.envelopeLevel));

      if (this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const focusedInst =
          this.instrumentInstances.find((i) => i.instanceId === this.focusedInstanceId) ??
          this.instrumentInstances[0];

        for (const route of this.modRoutes) {
          if (!route.enabled || Math.abs(route.depth) < 0.005) continue;
          const srcVal = this.modSources[route.source]?.currentValue ?? 0;

          if (route.targetNodeId === 'instrument' && focusedInst) {
            if (route.targetParam === 'cutoffHz') {
              const base = focusedInst.overrides.cutoffHz;
              const modded = Math.max(
                90,
                Math.min(14000, base * Math.pow(2, srcVal * route.depth * 2.2))
              );
              this.activeVoices.forEach((voices) => {
                voices.forEach((v) =>
                  v.filterNodes.forEach((f) => f.frequency.setTargetAtTime(modded, now, 0.02))
                );
              });
            } else if (route.targetParam === 'detuneCents') {
              const base = focusedInst.overrides.detuneCents;
              const modded = Math.max(0, base + srcVal * route.depth * 45);
              this.activeVoices.forEach((voices) => {
                voices.forEach((v) => {
                  if (v.oscillators[1]) {
                    v.oscillators[1].detune.setTargetAtTime(modded, now, 0.02);
                  }
                });
              });
            }
          } else {
            const nodeModel = this.routedChain.find((n) => n.instanceId === route.targetNodeId);
            const built = this.builtFxMap.get(route.targetNodeId);
            if (nodeModel && built && !nodeModel.bypassed) {
              const baseVal = nodeModel.params[route.targetParam];
              if (typeof baseVal === 'number') {
                let modded = baseVal;
                if (
                  route.targetParam === 'cutoff' ||
                  route.targetParam === 'centerHz' ||
                  route.targetParam === 'damping'
                ) {
                  modded = Math.max(
                    120,
                    Math.min(14000, baseVal * Math.pow(2, srcVal * route.depth * 1.8))
                  );
                } else if (route.targetParam === 'timeMs') {
                  modded = Math.max(25, Math.min(950, baseVal + srcVal * route.depth * 120));
                } else if (route.targetParam === 'rate') {
                  modded = Math.max(0.05, Math.min(6, baseVal + srcVal * route.depth * 1.5));
                } else if (route.targetParam === 'drive') {
                  modded = Math.max(1, Math.min(24, baseVal + srcVal * route.depth * 8));
                } else if (route.targetParam === 'width' || route.targetParam === 'feedback') {
                  modded = Math.max(0, Math.min(0.95, baseVal + srcVal * route.depth * 0.35));
                }
                built.updateParam(route.targetParam, modded);
              }
            }
          }
        }
      }

      this.modRafId = requestAnimationFrame(tick);
    };
    this.modRafId = requestAnimationFrame(tick);
  }

  public rebuildSignalGraph(
    chain: RoutedFxNode[],
    topology: RoutingTopology,
    parallelBusMix: number
  ): void {
    this.routedChain = chain;
    this.currentTopology = topology;
    this.parallelBusMix = parallelBusMix;

    if (
      !this.ctx ||
      !this.instrumentBus ||
      !this.mainSumBus ||
      !this.parallelSendBus ||
      !this.parallelReturnGain
    ) {
      return;
    }

    this.instrumentBus.disconnect();
    this.parallelSendBus.disconnect();
    this.builtFxMap.forEach((fx) => fx.dispose());
    this.builtFxMap.clear();

    this.parallelReturnGain.gain.setTargetAtTime(
      topology === 'parallel-split' ? parallelBusMix : 0,
      this.ctx.currentTime,
      0.02
    );

    const mainNodes: BuiltFxInstance[] = [];
    const parallelNodes: BuiltFxInstance[] = [];

    for (const node of chain) {
      const built = this.createFxInstance(this.ctx, node);
      this.builtFxMap.set(node.instanceId, built);
      if (topology === 'parallel-split' && node.bus === 'parallel') {
        parallelNodes.push(built);
      } else {
        mainNodes.push(built);
      }
    }

    let prevMain: AudioNode = this.instrumentBus;
    for (const fx of mainNodes) {
      prevMain.connect(fx.input);
      prevMain = fx.output;
    }
    prevMain.connect(this.mainSumBus);

    if (topology === 'parallel-split' && parallelNodes.length > 0) {
      this.instrumentBus.connect(this.parallelSendBus);
      let prevPar: AudioNode = this.parallelSendBus;
      for (const fx of parallelNodes) {
        prevPar.connect(fx.input);
        prevPar = fx.output;
      }
      prevPar.connect(this.parallelReturnGain);
    }
  }

  public updateFxNodeParam(instanceId: string, key: string, value: number): void {
    const node = this.routedChain.find((n) => n.instanceId === instanceId);
    if (node) {
      node.params[key] = value;
    }
    const built = this.builtFxMap.get(instanceId);
    if (built) {
      built.updateParam(key, value);
    }
  }

  public updateFxNodeMix(instanceId: string, mix: number, bypassed: boolean): void {
    const node = this.routedChain.find((n) => n.instanceId === instanceId);
    if (node) {
      node.mix = mix;
      node.bypassed = bypassed;
    }
    const built = this.builtFxMap.get(instanceId);
    if (built) {
      built.updateMix(mix, bypassed);
    }
  }

  public updateParallelMix(mix: number): void {
    this.parallelBusMix = mix;
    if (this.ctx && this.parallelReturnGain) {
      this.parallelReturnGain.gain.setTargetAtTime(
        this.currentTopology === 'parallel-split' ? mix : 0,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  private createFxInstance(ctx: AudioContext, node: RoutedFxNode): BuiltFxInstance {
    const input = ctx.createGain();
    const output = ctx.createGain();
    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();

    const applyMix = (mix: number, bypassed: boolean) => {
      const now = ctx.currentTime;
      if (bypassed) {
        dryGain.gain.setTargetAtTime(1, now, 0.015);
        wetGain.gain.setTargetAtTime(0, now, 0.015);
      } else {
        dryGain.gain.setTargetAtTime(1 - mix * 0.75, now, 0.015);
        wetGain.gain.setTargetAtTime(mix, now, 0.015);
      }
    };
    applyMix(node.mix, node.bypassed);

    input.connect(dryGain);
    dryGain.connect(output);
    wetGain.connect(output);

    const disposables: AudioNode[] = [input, output, dryGain, wetGain];
    const oscs: OscillatorNode[] = [];
    let updateParam = (_key: string, _val: number) => {};

    switch (node.pluginId) {
      case 'parametric-eq': {
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 120;
        low.gain.value = node.params.lowGain ?? 1.5;

        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.frequency.value = 1000;
        mid.Q.value = 1.2;
        mid.gain.value = node.params.midGain ?? -1;

        const high = ctx.createBiquadFilter();
        high.type = 'highshelf';
        high.frequency.value = 4500;
        high.gain.value = node.params.highGain ?? 2.5;

        input.connect(low);
        low.connect(mid);
        mid.connect(high);
        high.connect(wetGain);
        disposables.push(low, mid, high);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'lowGain') low.gain.setTargetAtTime(val, now, 0.02);
          if (key === 'midGain') mid.gain.setTargetAtTime(val, now, 0.02);
          if (key === 'highGain') high.gain.setTargetAtTime(val, now, 0.02);
        };
        break;
      }

      case 'tape-sat': {
        const shaper = ctx.createWaveShaper();
        shaper.oversample = '2x';
        shaper.curve = createSaturationCurve(node.params.drive ?? 6.5);

        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = node.params.tone ?? 6800;

        const trim = ctx.createGain();
        trim.gain.value = node.params.output ?? 0.9;

        input.connect(shaper);
        shaper.connect(tone);
        tone.connect(trim);
        trim.connect(wetGain);
        disposables.push(shaper, tone, trim);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'drive') shaper.curve = createSaturationCurve(val);
          if (key === 'tone') tone.frequency.setTargetAtTime(val, now, 0.02);
          if (key === 'output') trim.gain.setTargetAtTime(val, now, 0.02);
        };
        break;
      }

      case 'bbd-chorus': {
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const delayL = ctx.createDelay(0.05);
        const delayR = ctx.createDelay(0.05);
        delayL.delayTime.value = 0.015;
        delayR.delayTime.value = 0.021;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = node.params.rate ?? 0.65;

        const depthL = ctx.createGain();
        const depthR = ctx.createGain();
        const dSec = (node.params.depth ?? 4.2) / 1000;
        depthL.gain.value = dSec;
        depthR.gain.value = -dSec * (node.params.spread ?? 0.85);

        lfo.connect(depthL);
        lfo.connect(depthR);
        depthL.connect(delayL.delayTime);
        depthR.connect(delayR.delayTime);
        lfo.start();
        oscs.push(lfo);

        input.connect(splitter);
        splitter.connect(delayL, 0);
        splitter.connect(delayR, 1);
        delayL.connect(merger, 0, 0);
        delayR.connect(merger, 0, 1);
        merger.connect(wetGain);
        disposables.push(splitter, merger, delayL, delayR, depthL, depthR);

        let curDepth = node.params.depth ?? 4.2;
        let curSpread = node.params.spread ?? 0.85;
        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'rate') lfo.frequency.setTargetAtTime(val, now, 0.02);
          if (key === 'depth') {
            curDepth = val;
            depthL.gain.setTargetAtTime(curDepth / 1000, now, 0.02);
            depthR.gain.setTargetAtTime(-(curDepth / 1000) * curSpread, now, 0.02);
          }
          if (key === 'spread') {
            curSpread = val;
            depthR.gain.setTargetAtTime(-(curDepth / 1000) * curSpread, now, 0.02);
          }
        };
        break;
      }

      case 'opto-comp': {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = node.params.threshold ?? -18;
        comp.ratio.value = node.params.ratio ?? 4;
        comp.attack.value = 0.012;
        comp.release.value = 0.22;

        const makeup = ctx.createGain();
        makeup.gain.value = node.params.makeup ?? 1.25;

        input.connect(comp);
        comp.connect(makeup);
        makeup.connect(wetGain);
        disposables.push(comp, makeup);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'threshold') comp.threshold.setTargetAtTime(val, now, 0.02);
          if (key === 'ratio') comp.ratio.setTargetAtTime(val, now, 0.02);
          if (key === 'makeup') makeup.gain.setTargetAtTime(val, now, 0.02);
        };
        break;
      }

      case 'tape-delay': {
        const delayL = ctx.createDelay(1.5);
        const delayR = ctx.createDelay(1.5);
        const timeSec = (node.params.timeMs ?? 320) / 1000;
        delayL.delayTime.value = timeSec;
        delayR.delayTime.value = timeSec * 1.12;

        const fbGain = ctx.createGain();
        fbGain.gain.value = node.params.feedback ?? 0.42;

        const damp = ctx.createBiquadFilter();
        damp.type = 'lowpass';
        damp.frequency.value = node.params.damping ?? 3400;

        const merger = ctx.createChannelMerger(2);

        input.connect(delayL);
        delayL.connect(damp);
        damp.connect(fbGain);
        fbGain.connect(delayR);
        delayR.connect(delayL);

        delayL.connect(merger, 0, 0);
        delayR.connect(merger, 0, 1);
        merger.connect(wetGain);
        disposables.push(delayL, delayR, fbGain, damp, merger);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'timeMs') {
            delayL.delayTime.setTargetAtTime(val / 1000, now, 0.05);
            delayR.delayTime.setTargetAtTime((val / 1000) * 1.12, now, 0.05);
          }
          if (key === 'feedback') fbGain.gain.setTargetAtTime(Math.min(0.88, val), now, 0.02);
          if (key === 'damping') damp.frequency.setTargetAtTime(val, now, 0.02);
        };
        break;
      }

      case 'hall-reverb': {
        const predelay = ctx.createDelay(0.2);
        predelay.delayTime.value = (node.params.predelay ?? 18) / 1000;

        const convolver = ctx.createConvolver();
        let curDecay = node.params.decay ?? 2.4;
        let curDamping = node.params.damping ?? 5200;
        convolver.buffer = createReverbImpulse(ctx, curDecay, curDamping);

        input.connect(predelay);
        predelay.connect(convolver);
        convolver.connect(wetGain);
        disposables.push(predelay, convolver);

        let regenTimeout: number | null = null;
        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'predelay') {
            predelay.delayTime.setTargetAtTime(val / 1000, now, 0.02);
          } else if (key === 'decay' || key === 'damping') {
            if (key === 'decay') curDecay = val;
            if (key === 'damping') curDamping = val;
            if (regenTimeout) window.clearTimeout(regenTimeout);
            regenTimeout = window.setTimeout(() => {
              convolver.buffer = createReverbImpulse(ctx, curDecay, curDamping);
            }, 60);
          }
        };
        break;
      }

      case 'sv-filter': {
        const filter = ctx.createBiquadFilter();
        const modeVal = Math.round(node.params.mode ?? 0);
        filter.type = modeVal === 1 ? 'bandpass' : modeVal === 2 ? 'highpass' : 'lowpass';
        filter.frequency.value = node.params.cutoff ?? 3200;
        filter.Q.value = node.params.resonance ?? 3.5;

        input.connect(filter);
        filter.connect(wetGain);
        disposables.push(filter);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'cutoff') filter.frequency.setTargetAtTime(val, now, 0.02);
          if (key === 'resonance') filter.Q.setTargetAtTime(val, now, 0.02);
          if (key === 'mode') {
            const m = Math.round(val);
            filter.type = m === 1 ? 'bandpass' : m === 2 ? 'highpass' : 'lowpass';
          }
        };
        break;
      }

      case 'stereo-phaser': {
        const stages: BiquadFilterNode[] = [];
        const centerHz = node.params.centerHz ?? 980;
        for (let i = 0; i < 4; i++) {
          const ap = ctx.createBiquadFilter();
          ap.type = 'allpass';
          ap.frequency.value = centerHz * (1 + i * 0.25);
          ap.Q.value = 1.8;
          stages.push(ap);
        }

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = node.params.rate ?? 0.45;

        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 600;
        lfo.connect(lfoGain);
        stages.forEach((ap) => lfoGain.connect(ap.frequency));
        lfo.start();
        oscs.push(lfo);

        const fb = ctx.createGain();
        fb.gain.value = node.params.feedback ?? 0.5;

        input.connect(stages[0]);
        stages[0].connect(stages[1]);
        stages[1].connect(stages[2]);
        stages[2].connect(stages[3]);
        stages[3].connect(wetGain);
        stages[3].connect(fb);
        fb.connect(stages[0]);
        disposables.push(...stages, lfoGain, fb);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'rate') lfo.frequency.setTargetAtTime(val, now, 0.02);
          if (key === 'centerHz') {
            stages.forEach((ap, i) =>
              ap.frequency.setTargetAtTime(val * (1 + i * 0.25), now, 0.02)
            );
          }
          if (key === 'feedback') fb.gain.setTargetAtTime(Math.min(0.88, val), now, 0.02);
        };
        break;
      }

      case 'bit-decimator': {
        const preDrive = ctx.createGain();
        preDrive.gain.value = node.params.drive ?? 1.1;

        const shaper = ctx.createWaveShaper();
        shaper.curve = createBitcrushCurve(node.params.bits ?? 8);

        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = node.params.crushTone ?? 5400;

        input.connect(preDrive);
        preDrive.connect(shaper);
        shaper.connect(tone);
        tone.connect(wetGain);
        disposables.push(preDrive, shaper, tone);

        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'bits') shaper.curve = createBitcrushCurve(val);
          if (key === 'crushTone') tone.frequency.setTargetAtTime(val, now, 0.02);
          if (key === 'drive') preDrive.gain.setTargetAtTime(val, now, 0.02);
        };
        break;
      }

      case 'haas-widener': {
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const delayR = ctx.createDelay(0.05);
        delayR.delayTime.value =
          ((node.params.haasMs ?? 11.5) / 1000) * (node.params.width ?? 0.8);

        const panner = ctx.createStereoPanner();
        panner.pan.value = node.params.pan ?? 0;

        input.connect(splitter);
        splitter.connect(merger, 0, 0);
        splitter.connect(delayR, 1);
        delayR.connect(merger, 0, 1);
        merger.connect(panner);
        panner.connect(wetGain);
        disposables.push(splitter, merger, delayR, panner);

        let curHaas = node.params.haasMs ?? 11.5;
        let curWidth = node.params.width ?? 0.8;
        updateParam = (key, val) => {
          const now = ctx.currentTime;
          if (key === 'haasMs') {
            curHaas = val;
            delayR.delayTime.setTargetAtTime((curHaas / 1000) * curWidth, now, 0.02);
          }
          if (key === 'width') {
            curWidth = val;
            delayR.delayTime.setTargetAtTime((curHaas / 1000) * curWidth, now, 0.02);
          }
          if (key === 'pan') panner.pan.setTargetAtTime(val, now, 0.02);
        };
        break;
      }
    }

    return {
      instanceId: node.instanceId,
      pluginId: node.pluginId,
      input,
      output,
      dryGain,
      wetGain,
      bypassed: node.bypassed,
      updateParam,
      updateMix: applyMix,
      dispose: () => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
          }
        });
        disposables.forEach((d) => {
          try {
            d.disconnect();
          } catch {
            // ignore
          }
        });
      },
    };
  }

  public async noteOn(
    midiNote: number,
    velocity = 0.82,
    incomingChannel = 0,
    specificInstanceId?: string
  ): Promise<void> {
    const ctx = await this.ensureContext();
    if (!this.instrumentBus) return;

    this.lastTriggerTimestamp = performance.now();

    // Filter which open/layered instruments respond to this note
    const targets = this.instrumentInstances.filter((inst) => {
      if (specificInstanceId) return inst.instanceId === specificInstanceId;
      if (!inst.armed || inst.muted) return false;
      if (incomingChannel === 0) return true; // On-screen/QWERTY triggers all armed layers
      return inst.midiChannel === 0 || inst.midiChannel === incomingChannel;
    });

    if (targets.length === 0) return;

    // Retrigger cleanly for this note
    this.noteOff(midiNote, true, specificInstanceId);

    for (const instState of targets) {
      const def = this.instrumentCatalog.get(instState.instrumentId);
      if (!def) continue;

      const recipe = def.recipe;
      const p = instState.overrides;
      const now = ctx.currentTime;
      const transposedNote = Math.max(12, Math.min(120, midiNote + instState.transpose));
      const freq = midiToFreq(transposedNote);

      if (recipe.engine === 'drum-kit') {
        this.triggerDrumVoice(ctx, transposedNote, velocity * instState.gain, p);
        continue;
      }

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);
      const peakGain = Math.max(0.02, velocity * 0.25 * instState.gain);
      const sustainGain = Math.max(0.001, peakGain * p.sustain);
      voiceGain.gain.linearRampToValueAtTime(peakGain, now + Math.max(0.004, p.attack));
      voiceGain.gain.exponentialRampToValueAtTime(
        sustainGain,
        now + Math.max(0.01, p.attack + p.decay)
      );

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(16000, p.cutoffHz * 1.45), now);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(80, p.cutoffHz),
        now + Math.max(0.02, p.attack + p.decay)
      );
      filter.Q.setValueAtTime(p.resonance, now);

      const oscs: OscillatorNode[] = [];
      const subNodes: AudioNode[] = [voiceGain, filter];

      const oscA = ctx.createOscillator();
      oscA.type = recipe.waveformA;
      oscA.frequency.setValueAtTime(freq, now);
      oscA.detune.setValueAtTime(this.pitchBendSemitones * 100, now);
      oscA.connect(filter);
      oscs.push(oscA);

      const oscB = ctx.createOscillator();
      oscB.type = recipe.waveformB;
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.setValueAtTime(p.detuneCents + this.pitchBendSemitones * 100, now);
      oscs.push(oscB);

      if (recipe.engine === 'fm' || recipe.engine === 'electric-piano') {
        const modGain = ctx.createGain();
        oscB.frequency.setValueAtTime(freq * recipe.fmRatio, now);
        modGain.gain.setValueAtTime(recipe.fmIndex * 1.6, now);
        modGain.gain.exponentialRampToValueAtTime(
          Math.max(4, recipe.fmIndex * 0.35),
          now + Math.max(0.05, p.decay)
        );
        oscB.connect(modGain);
        modGain.connect(oscA.frequency);
        subNodes.push(modGain);
      } else if (recipe.engine === 'additive') {
        const gB = ctx.createGain();
        gB.gain.value = 0.45;
        oscB.frequency.setValueAtTime(freq * 2, now);
        oscB.connect(gB);
        gB.connect(filter);

        const osc3 = ctx.createOscillator();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(freq * 3, now);
        const g3 = ctx.createGain();
        g3.gain.value = 0.22;
        osc3.connect(g3);
        g3.connect(filter);
        osc3.start(now);
        oscs.push(osc3);
        subNodes.push(gB, g3);
      } else {
        const gB = ctx.createGain();
        gB.gain.value = 0.72;
        oscB.connect(gB);
        gB.connect(filter);
        subNodes.push(gB);
      }

      if (p.subMix > 0.02) {
        const subOsc = ctx.createOscillator();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(freq * 0.5, now);
        const subGain = ctx.createGain();
        subGain.gain.value = p.subMix * 0.65;
        subOsc.connect(subGain);
        subGain.connect(filter);
        subOsc.start(now);
        oscs.push(subOsc);
        subNodes.push(subGain);
      }

      if (recipe.noiseBurst > 0.01 && this.noiseBuffer) {
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        const noiseBp = ctx.createBiquadFilter();
        noiseBp.type = 'bandpass';
        noiseBp.frequency.value = Math.min(8000, freq * 3.5);
        noiseBp.Q.value = 1.6;
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(
          recipe.noiseBurst * 0.45 * velocity * instState.gain,
          now
        );
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

        noiseSrc.connect(noiseBp);
        noiseBp.connect(noiseGain);
        noiseGain.connect(filter);
        noiseSrc.start(now);
        noiseSrc.stop(now + 0.06);
        subNodes.push(noiseSrc, noiseBp, noiseGain);
      }

      filter.connect(voiceGain);
      voiceGain.connect(this.instrumentBus);

      oscA.start(now);
      oscB.start(now);

      const stop = (immediate = false) => {
        const stopNow = ctx.currentTime;
        const rel = immediate ? 0.02 : Math.max(0.03, p.release);
        voiceGain.gain.cancelScheduledValues(stopNow);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), stopNow);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, stopNow + rel);

        window.setTimeout(() => {
          oscs.forEach((o) => {
            try {
              o.stop();
              o.disconnect();
            } catch {
              // ignore
            }
          });
          subNodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // ignore
            }
          });
        }, rel * 1000 + 35);
      };

      const existing = this.activeVoices.get(midiNote) ?? [];
      existing.push({
        note: midiNote,
        instanceId: instState.instanceId,
        stop,
        filterNodes: [filter],
        oscillators: oscs,
        baseFreq: freq,
      });
      this.activeVoices.set(midiNote, existing);
    }
  }

  private triggerDrumVoice(
    ctx: AudioContext,
    midiNote: number,
    velocity: number,
    p: InstrumentOverrideParams
  ): void {
    if (!this.instrumentBus) return;
    const now = ctx.currentTime;
    const slot = midiNote % 12;

    if (slot === 0 || slot === 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.85 * velocity, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.18, p.decay));
      osc.connect(gain);
      gain.connect(this.instrumentBus);
      osc.start(now);
      osc.stop(now + 0.65);
    } else if (slot === 2 || slot === 3 || slot === 4) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.45 * velocity, now);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(oscGain);
      oscGain.connect(this.instrumentBus);
      osc.start(now);
      osc.stop(now + 0.18);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = Math.min(4000, p.cutoffHz * 0.45);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.55 * velocity, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.instrumentBus);
        noise.start(now);
        noise.stop(now + 0.25);
      }
    } else if (slot === 5 || slot === 7 || slot === 9) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const base = 90 + slot * 16;
      osc.frequency.setValueAtTime(base * 1.6, now);
      osc.frequency.exponentialRampToValueAtTime(base, now + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5 * velocity, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc.connect(g);
      g.connect(this.instrumentBus);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32 * velocity, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + (slot === 10 ? 0.22 : 0.07));
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.instrumentBus);
      noise.start(now);
      noise.stop(now + 0.25);
    }
  }

  private triggerDrumVoiceToNode(
    ctx: AudioContext,
    targetNode: AudioNode,
    midiNote: number,
    velocity: number,
    p: InstrumentOverrideParams
  ): void {
    const now = ctx.currentTime;
    const slot = midiNote % 12;

    if (slot === 0 || slot === 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.85 * velocity, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.18, p.decay));
      osc.connect(gain);
      gain.connect(targetNode);
      osc.start(now);
      osc.stop(now + 0.65);
    } else if (slot === 2 || slot === 3 || slot === 4) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.45 * velocity, now);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(oscGain);
      oscGain.connect(targetNode);
      osc.start(now);
      osc.stop(now + 0.18);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = Math.min(4000, p.cutoffHz * 0.45);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.55 * velocity, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(targetNode);
        noise.start(now);
        noise.stop(now + 0.25);
      }
    } else if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32 * velocity, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + (slot === 10 ? 0.22 : 0.07));
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(targetNode);
      noise.start(now);
      noise.stop(now + 0.25);
    }
  }

  public async startHoldCube(
    inst: VstInstrument,
    baseMidi = 60,
    isMuted = false
  ): Promise<void> {
    const ctx = await this.ensureContext();
    if (!this.instrumentBus) return;

    this.stopHoldCube(inst.id);

    const cubeGain = ctx.createGain();
    const now = ctx.currentTime;
    cubeGain.gain.setValueAtTime(0.0001, now);
    cubeGain.gain.linearRampToValueAtTime(isMuted ? 0.0001 : 0.72, now + 0.04);
    cubeGain.connect(this.instrumentBus);

    const r = inst.recipe;
    const p: InstrumentOverrideParams = {
      cutoffHz: r.cutoffHz,
      resonance: r.resonance,
      attack: r.attack,
      decay: r.decay,
      sustain: r.sustain,
      release: r.release,
      detuneCents: r.detuneCents,
      subMix: r.subMix,
    };

    if (r.engine === 'drum-kit') {
      const pattern = [36, 42, 38, 42, 36, 42, 38, 46];
      let step = 0;
      this.triggerDrumVoiceToNode(ctx, cubeGain, pattern[0], 0.78, p);
      step = 1;
      const timerId = window.setInterval(() => {
        const note = pattern[step % pattern.length];
        this.triggerDrumVoiceToNode(ctx, cubeGain, note, step % 2 === 0 ? 0.78 : 0.56, p);
        step += 1;
      }, 240);

      this.heldCubes.set(inst.id, {
        gainNode: cubeGain,
        stop: () => {
          window.clearInterval(timerId);
          const stopNow = ctx.currentTime;
          cubeGain.gain.cancelScheduledValues(stopNow);
          cubeGain.gain.setTargetAtTime(0.0001, stopNow, 0.03);
          window.setTimeout(() => {
            try {
              cubeGain.disconnect();
            } catch {
              // ignore
            }
          }, 160);
        },
      });
      return;
    }

    const chordOffsets = [0, 4, 7, 11];
    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [cubeGain];

    chordOffsets.forEach((offset, idx) => {
      const freq = midiToFreq(Math.max(24, Math.min(108, baseMidi + offset)));
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);
      const targetLvl = idx === 0 ? 0.14 : 0.095;
      voiceGain.gain.linearRampToValueAtTime(targetLvl, now + Math.max(0.02, r.attack));

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(120, r.cutoffHz), now);
      filter.Q.setValueAtTime(r.resonance, now);

      const oscA = ctx.createOscillator();
      oscA.type = r.waveformA;
      oscA.frequency.setValueAtTime(freq, now);
      oscA.connect(filter);
      oscA.start(now);
      oscs.push(oscA);

      const oscB = ctx.createOscillator();
      oscB.type = r.waveformB;
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.setValueAtTime(r.detuneCents, now);
      if (r.engine === 'fm' || r.engine === 'electric-piano') {
        const modGain = ctx.createGain();
        oscB.frequency.setValueAtTime(freq * r.fmRatio, now);
        modGain.gain.setValueAtTime(r.fmIndex * 0.45, now);
        oscB.connect(modGain);
        modGain.connect(oscA.frequency);
        nodes.push(modGain);
      } else {
        const gB = ctx.createGain();
        gB.gain.value = 0.65;
        oscB.connect(gB);
        gB.connect(filter);
        nodes.push(gB);
      }
      oscB.start(now);
      oscs.push(oscB);

      if (idx === 0 && r.subMix > 0.02) {
        const subOsc = ctx.createOscillator();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(freq * 0.5, now);
        const subGain = ctx.createGain();
        subGain.gain.value = r.subMix * 0.55;
        subOsc.connect(subGain);
        subGain.connect(filter);
        subOsc.start(now);
        oscs.push(subOsc);
        nodes.push(subGain);
      }

      filter.connect(voiceGain);
      voiceGain.connect(cubeGain);
      nodes.push(filter, voiceGain);
    });

    this.heldCubes.set(inst.id, {
      gainNode: cubeGain,
      stop: () => {
        const stopNow = ctx.currentTime;
        const rel = Math.max(0.06, Math.min(0.45, r.release * 0.5));
        cubeGain.gain.cancelScheduledValues(stopNow);
        cubeGain.gain.setValueAtTime(Math.max(0.0001, cubeGain.gain.value), stopNow);
        cubeGain.gain.exponentialRampToValueAtTime(0.0001, stopNow + rel);
        window.setTimeout(() => {
          oscs.forEach((o) => {
            try {
              o.stop();
              o.disconnect();
            } catch {
              // ignore
            }
          });
          nodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // ignore
            }
          });
        }, rel * 1000 + 40);
      },
    });
  }

  public stopHoldCube(instrumentId: string): void {
    const entry = this.heldCubes.get(instrumentId);
    if (!entry) return;
    entry.stop();
    this.heldCubes.delete(instrumentId);
  }

  public syncHeldCubesMuteState(soloedIds: string[], mutedIds: string[]): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const hasSolo = soloedIds.length > 0;
    this.heldCubes.forEach((entry, instId) => {
      const isMuted = mutedIds.includes(instId) || (hasSolo && !soloedIds.includes(instId));
      entry.gainNode.gain.setTargetAtTime(isMuted ? 0.0001 : 0.72, now, 0.02);
    });
  }

  public releaseHeldVoicesForInstance(instanceId: string): void {
    this.activeVoices.forEach((voices, midiNote) => {
      const remaining: ActiveVoice[] = [];
      voices.forEach((v) => {
        if (v.instanceId === instanceId) v.stop(false);
        else remaining.push(v);
      });
      if (remaining.length > 0) this.activeVoices.set(midiNote, remaining);
      else this.activeVoices.delete(midiNote);
    });
  }

  public noteOff(midiNote: number, immediate = false, specificInstanceId?: string): void {
    const voices = this.activeVoices.get(midiNote);
    if (!voices) return;

    const heldInstanceIds = new Set(
      this.instrumentInstances.filter((i) => i.hold).map((i) => i.instanceId)
    );

    const remaining: ActiveVoice[] = [];
    voices.forEach((v) => {
      const matchesTarget = !specificInstanceId || v.instanceId === specificInstanceId;
      const keepLatched = !immediate && heldInstanceIds.has(v.instanceId);
      if (matchesTarget && !keepLatched) {
        v.stop(immediate);
      } else {
        remaining.push(v);
      }
    });

    if (remaining.length > 0) this.activeVoices.set(midiNote, remaining);
    else this.activeVoices.delete(midiNote);
  }

  public panicAllNotesOff(): void {
    this.activeVoices.forEach((voices) => voices.forEach((v) => v.stop(true)));
    this.activeVoices.clear();
    this.heldCubes.forEach((entry) => entry.stop());
    this.heldCubes.clear();
  }

  public async playPreviewChord(baseNote = 60, specificInstanceId?: string): Promise<void> {
    await this.ensureContext();
    const targetInst = specificInstanceId
      ? this.instrumentInstances.find((i) => i.instanceId === specificInstanceId)
      : this.instrumentInstances.find((i) => i.armed && !i.muted);

    const def = targetInst ? this.instrumentCatalog.get(targetInst.instrumentId) : null;
    const isDrum = def?.recipe.engine === 'drum-kit';
    if (isDrum) {
      void this.noteOn(36, 0.9, 0, specificInstanceId);
      window.setTimeout(() => void this.noteOn(42, 0.7, 0, specificInstanceId), 120);
      window.setTimeout(() => void this.noteOn(38, 0.85, 0, specificInstanceId), 240);
      window.setTimeout(() => void this.noteOn(42, 0.65, 0, specificInstanceId), 360);
      return;
    }

    const notes = [baseNote, baseNote + 4, baseNote + 7, baseNote + 11];
    notes.forEach((n, idx) => {
      window.setTimeout(() => {
        void this.noteOn(n, 0.72, 0, specificInstanceId);
      }, idx * 28);
    });
    window.setTimeout(() => {
      notes.forEach((n) => this.noteOff(n, false, specificInstanceId));
    }, 520);
  }

  public getTelemetryData(): {
    waveform: Uint8Array;
    spectrum: Uint8Array;
    peakDb: number;
    rmsLinear: number;
  } {
    if (!this.analyser) {
      return {
        waveform: this.timeDomainData,
        spectrum: this.freqDomainData,
        peakDb: -60,
        rmsLinear: 0,
      };
    }

    this.analyser.getByteTimeDomainData(this.timeDomainData);
    this.analyser.getByteFrequencyData(this.freqDomainData);

    let sumSq = 0;
    let maxPeak = 0;
    for (let i = 0; i < this.timeDomainData.length; i++) {
      const norm = (this.timeDomainData[i] - 128) / 128;
      sumSq += norm * norm;
      const abs = Math.abs(norm);
      if (abs > maxPeak) maxPeak = abs;
    }
    const rms = Math.sqrt(sumSq / this.timeDomainData.length);
    const peakDb =
      maxPeak > 0.0005 ? Math.max(-60, Math.min(0, 20 * Math.log10(maxPeak))) : -60;

    return {
      waveform: this.timeDomainData,
      spectrum: this.freqDomainData,
      peakDb,
      rmsLinear: rms,
    };
  }

  public dispose(): void {
    if (this.modRafId !== null) {
      cancelAnimationFrame(this.modRafId);
      this.modRafId = null;
    }
    this.finishRecordingInternal(false);
    this.panicAllNotesOff();
    this.builtFxMap.forEach((fx) => fx.dispose());
    this.builtFxMap.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const polyGridAudio = new PolyGridAudioEngine();
