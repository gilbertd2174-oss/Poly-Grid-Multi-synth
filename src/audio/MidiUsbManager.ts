import { MidiDeviceInfo, MidiEventEntry, UsbDeviceInfo } from '../types/polygrid';

export interface MidiCallbacks {
  onNoteOn: (note: number, velocity: number, channel: number, sourceName: string) => void;
  onNoteOff: (note: number, channel: number, sourceName: string) => void;
  onControlChange: (cc: number, value: number, channel: number, sourceName: string) => void;
  onPitchBend: (bendNormalized: number, channel: number, sourceName: string) => void;
  onDevicesChanged: (devices: MidiDeviceInfo[]) => void;
  onMidiEventLog: (entry: MidiEventEntry) => void;
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  opened: boolean;
  open: () => Promise<void>;
  selectConfiguration: (configurationValue: number) => Promise<void>;
  configuration?: { configurationValue: number } | null;
}

interface NavigatorWithUsb extends Navigator {
  usb?: {
    getDevices: () => Promise<UsbDeviceLike[]>;
    requestDevice: (options: { filters: Array<Record<string, number>> }) => Promise<UsbDeviceLike>;
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
  };
}

export class MidiUsbManager {
  private midiAccess: MIDIAccess | null = null;
  private callbacks: MidiCallbacks | null = null;
  private activeInputId: string | 'all' = 'all';

  public isMidiSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public isUsbSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithUsb).usb);
  }

  public setCallbacks(callbacks: MidiCallbacks): void {
    this.callbacks = callbacks;
  }

  public setActiveInput(inputId: string | 'all'): void {
    this.activeInputId = inputId;
  }

  public async connectMidi(): Promise<{ ok: boolean; error?: string; devices: MidiDeviceInfo[] }> {
    if (!this.isMidiSupported()) {
      return {
        ok: false,
        error: 'Web MIDI API is unavailable in this browser.',
        devices: [],
      };
    }

    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this.bindMidiInputs();
      this.midiAccess.onstatechange = () => {
        this.bindMidiInputs();
        this.callbacks?.onDevicesChanged(this.listMidiDevices());
      };
      const devices = this.listMidiDevices();
      this.callbacks?.onDevicesChanged(devices);
      return { ok: true, devices };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'MIDI access was denied by browser or iframe permissions.';
      return { ok: false, error: msg, devices: [] };
    }
  }

  public listMidiDevices(): MidiDeviceInfo[] {
    if (!this.midiAccess) return [];
    const list: MidiDeviceInfo[] = [];
    this.midiAccess.inputs.forEach((input) => {
      list.push({
        id: input.id,
        name: input.name || 'MIDI Input Device',
        manufacturer: input.manufacturer || 'Generic MIDI',
        type: 'input',
        state: input.state,
      });
    });
    this.midiAccess.outputs.forEach((output) => {
      list.push({
        id: output.id,
        name: output.name || 'MIDI Output Device',
        manufacturer: output.manufacturer || 'Generic MIDI',
        type: 'output',
        state: output.state,
      });
    });
    return list;
  }

  private bindMidiInputs(): void {
    if (!this.midiAccess) return;
    this.midiAccess.inputs.forEach((input) => {
      input.onmidimessage = (event: MIDIMessageEvent) => {
        if (this.activeInputId !== 'all' && input.id !== this.activeInputId) {
          return;
        }
        const data = event.data;
        if (!data || data.length < 2) return;
        const status = data[0];
        const cmd = status & 0xf0;
        const channel = (status & 0x0f) + 1;
        const d1 = data[1];
        const d2 = data.length > 2 ? data[2] : 0;
        const srcName = input.name || 'USB MIDI';
        const nowStr = new Date().toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        if (cmd === 0x90 && d2 > 0) {
          this.callbacks?.onNoteOn(d1, d2 / 127, channel, srcName);
          this.callbacks?.onMidiEventLog({
            id: `${Date.now()}-${Math.random()}`,
            timestamp: nowStr,
            kind: 'Note On',
            channel,
            data1: d1,
            data2: d2,
            sourceName: srcName,
          });
        } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
          this.callbacks?.onNoteOff(d1, channel, srcName);
          this.callbacks?.onMidiEventLog({
            id: `${Date.now()}-${Math.random()}`,
            timestamp: nowStr,
            kind: 'Note Off',
            channel,
            data1: d1,
            data2: 0,
            sourceName: srcName,
          });
        } else if (cmd === 0xb0) {
          this.callbacks?.onControlChange(d1, d2 / 127, channel, srcName);
          this.callbacks?.onMidiEventLog({
            id: `${Date.now()}-${Math.random()}`,
            timestamp: nowStr,
            kind: 'CC',
            channel,
            data1: d1,
            data2: d2,
            sourceName: srcName,
          });
        } else if (cmd === 0xe0) {
          const val14 = (d2 << 7) | d1;
          const norm = (val14 - 8192) / 8192;
          this.callbacks?.onPitchBend(norm, channel, srcName);
          this.callbacks?.onMidiEventLog({
            id: `${Date.now()}-${Math.random()}`,
            timestamp: nowStr,
            kind: 'Pitch Bend',
            channel,
            data1: d1,
            data2: d2,
            sourceName: srcName,
          });
        }
      };
    });
  }

  public sendMidiTestNote(note = 60, channel = 1): boolean {
    if (!this.midiAccess) return false;
    let sent = false;
    const ch = Math.max(0, Math.min(15, channel - 1));
    this.midiAccess.outputs.forEach((out) => {
      try {
        out.send([0x90 | ch, note, 100]);
        window.setTimeout(() => {
          out.send([0x80 | ch, note, 0]);
        }, 250);
        sent = true;
      } catch {
        // ignore disconnected output
      }
    });
    return sent;
  }

  public syncApcMiniLeds(activeSlotIndex: number): void {
    if (!this.midiAccess) return;
    this.midiAccess.outputs.forEach((out) => {
      try {
        for (let i = 0; i < 24; i++) {
          // APC Mini LED velocity: 1 = Green (idle cube), 5 = Amber (active cube)
          const vel = i + 1 === activeSlotIndex ? 5 : 1;
          out.send([0x90, i, vel]);
        }
      } catch {
        // ignore output send error
      }
    });
  }

  public async getPairedUsbDevices(): Promise<UsbDeviceInfo[]> {
    const nav = navigator as NavigatorWithUsb;
    if (!nav.usb) return [];
    try {
      const devices = await nav.usb.getDevices();
      return devices.map((d, idx) => ({
        id: `${d.vendorId}-${d.productId}-${d.serialNumber || idx}`,
        productName: d.productName || 'USB Audio / MIDI Device',
        manufacturerName: d.manufacturerName || `VID 0x${d.vendorId.toString(16).toUpperCase()}`,
        vendorId: d.vendorId,
        productId: d.productId,
        opened: d.opened,
      }));
    } catch {
      return [];
    }
  }

  public async requestUsbDevice(): Promise<{
    ok: boolean;
    device?: UsbDeviceInfo;
    error?: string;
  }> {
    const nav = navigator as NavigatorWithUsb;
    if (!nav.usb) {
      return { ok: false, error: 'WebUSB is unavailable in this browser.' };
    }
    try {
      // Request USB Audio / MIDI class devices or general USB synth interfaces
      const dev = await nav.usb.requestDevice({
        filters: [
          { classCode: 0x01 }, // USB Audio / MIDI class
          { classCode: 0x03 }, // USB HID controllers
          { classCode: 0xff }, // Vendor-specific audio interfaces
        ],
      });
      try {
        if (!dev.opened) {
          await dev.open();
          if (!dev.configuration) {
            await dev.selectConfiguration(1);
          }
        }
      } catch {
        // Device may already be claimed by OS audio/MIDI driver, which is expected on desktop
      }
      return {
        ok: true,
        device: {
          id: `${dev.vendorId}-${dev.productId}-${dev.serialNumber || Date.now()}`,
          productName: dev.productName || 'USB Audio / MIDI Interface',
          manufacturerName:
            dev.manufacturerName || `VID 0x${dev.vendorId.toString(16).toUpperCase()}`,
          vendorId: dev.vendorId,
          productId: dev.productId,
          opened: dev.opened,
        },
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'USB device selection cancelled or blocked.';
      return { ok: false, error: msg };
    }
  }
}

export const midiUsbManager = new MidiUsbManager();
