import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Cable, RotateCcw, Trash2, X } from 'lucide-react';

export interface MidiMapping {
  cc: number;
  channel: number;
  label: string;
}

export interface RegisteredMidiControl {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

interface ContextMenuState {
  id: string;
  label: string;
  x: number;
  y: number;
  onReset?: () => void;
}

interface MidiLearnContextValue {
  mappings: Record<string, MidiMapping>;
  learningTarget: { id: string; label: string } | null;
  registerControl: (ctrl: RegisteredMidiControl) => () => void;
  openContextMenu: (
    e: React.MouseEvent,
    opts: { id: string; label: string; onReset?: () => void }
  ) => void;
  startLearn: (id: string, label: string) => void;
  cancelLearn: () => void;
  clearMapping: (id: string) => void;
  clearAllMappings: () => void;
  handleIncomingCC: (
    cc: number,
    normVal: number,
    channel: number,
    sourceName: string
  ) => boolean;
}

const STORAGE_KEY = 'polygrid_midi_learn_v1';

const MidiLearnContext = createContext<MidiLearnContextValue | null>(null);

function snapValue(val: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  const snapped = Math.round((clamped - min) / step) * step + min;
  return Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
}

interface MidiLearnProviderProps {
  children: React.ReactNode;
  onRequestMidiConnect?: () => void;
}

export const MidiLearnProvider: React.FC<MidiLearnProviderProps> = ({
  children,
  onRequestMidiConnect,
}) => {
  const [mappings, setMappings] = useState<Record<string, MidiMapping>>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Record<string, MidiMapping>;
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const [learningTarget, setLearningTarget] = useState<{ id: string; label: string } | null>(
    null
  );
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const controlsRef = useRef<Map<string, RegisteredMidiControl>>(new Map());
  const mappingsRef = useRef(mappings);
  mappingsRef.current = mappings;
  const learningRef = useRef(learningTarget);
  learningRef.current = learningTarget;
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2600);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mappings));
    } catch {
      // ignore storage errors
    }
  }, [mappings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setLearningTarget(null);
      }
    };
    const onWindowPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-midi-learn-menu="true"]')) return;
      setContextMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onWindowPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onWindowPointerDown);
    };
  }, []);

  const registerControl = useCallback((ctrl: RegisteredMidiControl) => {
    controlsRef.current.set(ctrl.id, ctrl);
    return () => {
      const cur = controlsRef.current.get(ctrl.id);
      if (cur === ctrl) {
        controlsRef.current.delete(ctrl.id);
      }
    };
  }, []);

  const openContextMenu = useCallback(
    (e: React.MouseEvent, opts: { id: string; label: string; onReset?: () => void }) => {
      e.preventDefault();
      e.stopPropagation();
      const menuWidth = 224;
      const menuHeight = 165;
      const x = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, e.clientX));
      const y = Math.max(8, Math.min(window.innerHeight - menuHeight - 8, e.clientY));
      setContextMenu({
        id: opts.id,
        label: opts.label,
        x,
        y,
        onReset: opts.onReset,
      });
    },
    []
  );

  const startLearn = useCallback(
    (id: string, label: string) => {
      setContextMenu(null);
      setLearningTarget({ id, label });
      onRequestMidiConnect?.();
    },
    [onRequestMidiConnect]
  );

  const cancelLearn = useCallback(() => {
    setLearningTarget(null);
  }, []);

  const clearMapping = useCallback(
    (id: string) => {
      setContextMenu(null);
      setMappings((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        const removed = next[id];
        delete next[id];
        showNotice(`Cleared CC ${removed.cc} from ${removed.label}`);
        return next;
      });
    },
    [showNotice]
  );

  const clearAllMappings = useCallback(() => {
    setMappings({});
    setContextMenu(null);
    setLearningTarget(null);
    showNotice('Cleared all MIDI Learn mappings');
  }, [showNotice]);

  const applyNormalizedToControl = useCallback((id: string, normVal: number): boolean => {
    const ctrl = controlsRef.current.get(id);
    if (!ctrl) return false;
    const raw = ctrl.min + Math.max(0, Math.min(1, normVal)) * (ctrl.max - ctrl.min);
    const val = snapValue(raw, ctrl.min, ctrl.max, ctrl.step);
    ctrl.onChange(val);
    return true;
  }, []);

  const handleIncomingCC = useCallback(
    (cc: number, normVal: number, channel: number, sourceName: string): boolean => {
      const target = learningRef.current;
      if (target) {
        setMappings((prev) => ({
          ...prev,
          [target.id]: { cc, channel, label: target.label },
        }));
        setLearningTarget(null);
        applyNormalizedToControl(target.id, normVal);
        showNotice(`Mapped ${sourceName} CC ${cc} → ${target.label}`);
        return true;
      }

      const entries = Object.entries(mappingsRef.current);
      let matchedAny = false;
      for (const [ctrlId, map] of entries) {
        if (map.cc === cc) {
          if (applyNormalizedToControl(ctrlId, normVal)) {
            matchedAny = true;
          }
        }
      }
      return matchedAny;
    },
    [applyNormalizedToControl, showNotice]
  );

  const value = useMemo<MidiLearnContextValue>(
    () => ({
      mappings,
      learningTarget,
      registerControl,
      openContextMenu,
      startLearn,
      cancelLearn,
      clearMapping,
      clearAllMappings,
      handleIncomingCC,
    }),
    [
      mappings,
      learningTarget,
      registerControl,
      openContextMenu,
      startLearn,
      cancelLearn,
      clearMapping,
      clearAllMappings,
      handleIncomingCC,
    ]
  );

  const menuMapping = contextMenu ? mappings[contextMenu.id] : undefined;
  const isLearningMenuTarget =
    Boolean(contextMenu) && learningTarget?.id === contextMenu?.id;

  return (
    <MidiLearnContext.Provider value={value}>
      {children}

      {/* Right-Click Studio Context Menu */}
      {contextMenu && (
        <div
          data-midi-learn-menu="true"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-[120] w-56 rounded-md border border-[#2C3649] bg-[#11151E] shadow-2xl overflow-hidden text-xs select-none"
        >
          <div className="px-3 py-2 border-b border-[#1E2533] bg-[#161B26] flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 truncate">{contextMenu.label}</span>
            {menuMapping && (
              <span className="font-mono text-[10px] text-cyan-400 tabular-nums shrink-0">
                CC {menuMapping.cc}
              </span>
            )}
          </div>

          <div className="p-1 space-y-0.5">
            {isLearningMenuTarget ? (
              <button
                type="button"
                onClick={() => {
                  cancelLearn();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-amber-300 hover:bg-[#1A2130]"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>Cancel MIDI Learn</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startLearn(contextMenu.id, contextMenu.label)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-cyan-300 hover:bg-[#1A2332] font-medium"
              >
                <Cable className="w-3.5 h-3.5 shrink-0" />
                <span>{menuMapping ? 'Re-Learn MIDI CC' : 'MIDI Learn'}</span>
              </button>
            )}

            {menuMapping && (
              <button
                type="button"
                onClick={() => clearMapping(contextMenu.id)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-rose-300 hover:bg-[#1E1922]"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Clear MIDI CC {menuMapping.cc}</span>
              </button>
            )}

            {contextMenu.onReset && (
              <button
                type="button"
                onClick={() => {
                  contextMenu.onReset?.();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-slate-300 hover:bg-[#1A202C]"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Reset to Default</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active MIDI Learn Listening HUD */}
      {learningTarget && (
        <div className="fixed bottom-4 right-4 z-[110] rounded-md border border-cyan-500/70 bg-[#101824] px-3.5 py-2.5 shadow-2xl flex items-center gap-3 text-xs">
          <Cable className="w-4 h-4 text-cyan-400 shrink-0" />
          <div>
            <div className="font-semibold text-cyan-300">
              MIDI Learn Armed · {learningTarget.label}
            </div>
            <div className="text-[11px] text-slate-300">
              Move any knob or fader on your MIDI controller (Esc to cancel)
            </div>
          </div>
          <button
            type="button"
            onClick={cancelLearn}
            className="px-2 py-1 rounded border border-[#2C374B] bg-[#161E2B] text-slate-300 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Confirmation Toast */}
      {!learningTarget && notice && (
        <div className="fixed bottom-4 right-4 z-[110] rounded-md border border-amber-500/50 bg-[#131720] px-3 py-2 shadow-xl text-xs font-medium text-amber-300">
          {notice}
        </div>
      )}
    </MidiLearnContext.Provider>
  );
};

export function useMidiLearn(): MidiLearnContextValue | null {
  return useContext(MidiLearnContext);
}
