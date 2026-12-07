import React from 'react';
import { Cable, Usb, Volume2, X } from 'lucide-react';
import { MidiDeviceInfo, MidiEventEntry, UsbDeviceInfo } from '../types/polygrid';

interface MidiUsbPanelProps {
  midiSupported: boolean;
  usbSupported: boolean;
  midiConnected: boolean;
  midiError: string | null;
  usbError: string | null;
  midiDevices: MidiDeviceInfo[];
  usbDevices: UsbDeviceInfo[];
  activeMidiInputId: string;
  midiLogs: MidiEventEntry[];
  onConnectMidi: () => void;
  onSelectMidiInput: (id: string) => void;
  onSendMidiTest: () => void;
  onPairUsb: () => void;
  onClose: () => void;
}

export const MidiUsbPanel: React.FC<MidiUsbPanelProps> = ({
  midiSupported,
  usbSupported,
  midiConnected,
  midiError,
  usbError,
  midiDevices,
  usbDevices,
  activeMidiInputId,
  midiLogs,
  onConnectMidi,
  onSelectMidiInput,
  onSendMidiTest,
  onPairUsb,
  onClose,
}) => {
  const midiInputs = midiDevices.filter((d) => d.type === 'input');
  const midiOutputs = midiDevices.filter((d) => d.type === 'output');

  return (
    <section className="border-b border-[#1E2430] bg-[#0F131A] px-4 sm:px-6 py-4">
      <div className="max-w-[1600px] mx-auto space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Cable className="w-4 h-4 text-cyan-400" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Hardware MIDI &amp; USB Audio Interface Routing
            </h2>
            <span className="text-xs text-slate-400">
              {midiInputs.length} MIDI In · {midiOutputs.length} MIDI Out · {usbDevices.length} USB Paired
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1A202B]"
            aria-label="Close MIDI and USB panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Web MIDI Controller Box */}
          <div className="rounded-md border border-[#1F2634] bg-[#12161E] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-200">
                Web MIDI Ports
              </div>
              <div className="flex items-center gap-1.5">
                {midiOutputs.length > 0 && (
                  <button
                    type="button"
                    onClick={onSendMidiTest}
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#18202C] hover:bg-[#212B3B] border border-[#2B3548] text-[11px] text-slate-200 whitespace-nowrap"
                  >
                    <Volume2 className="w-3 h-3 text-amber-400" />
                    <span>Ping Out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onConnectMidi}
                  disabled={!midiSupported}
                  className="px-2.5 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/50 text-[11px] font-medium text-cyan-300 disabled:opacity-40 whitespace-nowrap"
                >
                  {midiConnected ? 'Rescan MIDI' : 'Connect MIDI'}
                </button>
              </div>
            </div>

            {midiError && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1.5">
                {midiError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="midi-input-port" className="text-[11px] text-slate-400 block">
                Active MIDI Input Port
              </label>
              <select
                id="midi-input-port"
                value={activeMidiInputId}
                onChange={(e) => onSelectMidiInput(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#242B3A] rounded px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Connected MIDI Inputs ({midiInputs.length})</option>
                {midiInputs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.manufacturer})
                  </option>
                ))}
              </select>
            </div>

            <div className="text-[11px] text-slate-400 leading-relaxed">
              CC Map: <span className="font-mono text-slate-300">CC74</span> Cutoff ·{' '}
              <span className="font-mono text-slate-300">CC71</span> Resonance ·{' '}
              <span className="font-mono text-slate-300">CC7</span> Master ·{' '}
              <span className="font-mono text-slate-300">PitchBend</span> ±2st
            </div>
          </div>

          {/* WebUSB Hardware Interface Box */}
          <div className="rounded-md border border-[#1F2634] bg-[#12161E] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Usb className="w-3.5 h-3.5 text-amber-400" />
                <span>USB Hardware Interfaces</span>
              </div>
              <button
                type="button"
                onClick={onPairUsb}
                disabled={!usbSupported}
                className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 text-[11px] font-medium text-amber-300 disabled:opacity-40 whitespace-nowrap"
              >
                Pair USB Device
              </button>
            </div>

            {usbError && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1.5">
                {usbError}
              </p>
            )}

            {usbDevices.length === 0 ? (
              <div className="rounded border border-dashed border-[#242B3A] bg-[#0B0D11] p-3 text-xs text-slate-400">
                No USB synth or audio/MIDI hardware paired yet. Click Pair USB Device to connect a USB controller or class-compliant synth.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[112px] overflow-y-auto">
                {usbDevices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#222938] bg-[#0B0D11] px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {dev.productName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {dev.manufacturerName} · PID 0x{dev.productId.toString(16).toUpperCase()}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-cyan-400 whitespace-nowrap">
                      {dev.opened ? 'USB Linked' : 'Paired'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live MIDI Monitor */}
          <div className="rounded-md border border-[#1F2634] bg-[#12161E] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Live MIDI Activity
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {midiLogs.length} events
              </span>
            </div>

            {midiLogs.length === 0 ? (
              <div className="rounded border border-dashed border-[#242B3A] bg-[#0B0D11] p-3 text-xs text-slate-400">
                Waiting for incoming MIDI notes, CC sweeps, or pitch bend messages from connected hardware.
              </div>
            ) : (
              <div className="space-y-1 max-h-[112px] overflow-y-auto font-mono text-[11px] tabular-nums">
                {midiLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0B0D11] border border-[#1C222E]"
                  >
                    <span className="text-slate-500">{log.timestamp}</span>
                    <span className="text-cyan-400">Ch {log.channel}</span>
                    <span className="text-slate-200">{log.kind}</span>
                    <span className="text-amber-400">
                      {log.data1} / {log.data2}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
