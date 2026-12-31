import React, { createContext, useCallback, useContext, useState } from 'react';
import { Wifi, X, CheckCircle2 } from 'lucide-react';

const BASIC_MODE_STORAGE_KEY = 'zamconnect_basic_mode_v1';

interface BasicModeContextValue {
  basicMode: boolean;
  setBasicMode: (next: boolean) => void;
  toggleBasicMode: () => void;
}

const BasicModeContext = createContext<BasicModeContextValue>({
  basicMode: false,
  setBasicMode: () => undefined,
  toggleBasicMode: () => undefined,
});

function readStoredBasicMode(): boolean {
  try {
    return localStorage.getItem(BASIC_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const BasicModeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [basicMode, setBasicModeState] = useState<boolean>(() =>
    readStoredBasicMode()
  );

  const setBasicMode = useCallback((next: boolean) => {
    setBasicModeState(next);
    try {
      localStorage.setItem(BASIC_MODE_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleBasicMode = useCallback(() => {
    setBasicModeState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(BASIC_MODE_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <BasicModeContext.Provider
      value={{ basicMode, setBasicMode, toggleBasicMode }}
    >
      {children}
    </BasicModeContext.Provider>
  );
};

export function useBasicMode(): BasicModeContextValue {
  return useContext(BasicModeContext);
}

export const WhyBasicModeModal: React.FC<{
  basicMode: boolean;
  onToggleBasicMode: () => void;
  onClose: () => void;
}> = ({ basicMode, onToggleBasicMode, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Why Basic Mode"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#141417] border border-white/15 p-5 text-white flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Why Basic Mode?
              </h2>
              <p className="text-xs text-emerald-400 font-semibold">
                Save your data bundles on 2G / slow networks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-zinc-300 leading-relaxed">
          Videos and photos eat mobile data bundles fast. Turn{' '}
          <strong className="text-white">Basic Mode</strong> ON whenever your
          bundle is low or your signal is slow:
        </p>

        <ul className="flex flex-col gap-2.5 text-sm text-zinc-200">
          {[
            'Zero images, avatars, videos, or story photos downloaded.',
            'Shows compact text-only posts and messages.',
            'Stops background auto-refresh — loads only when you tap Refresh.',
            'Loads fast even on 2G connections and saves up to 95% data.',
          ].map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onToggleBasicMode();
              onClose();
            }}
            className={`flex-1 min-h-[44px] rounded-xl text-sm font-bold cursor-pointer ${
              basicMode
                ? 'bg-white/10 hover:bg-white/15 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {basicMode ? 'Turn OFF Basic Mode' : 'Turn ON Basic Mode'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
