import React, { useState } from 'react';
import { RefreshCw, Sparkles, Loader2 } from 'lucide-react';
import { applyAppUpdate } from '../lib/appVersion.ts';

interface UpdateBannerProps {
  remoteVersion?: string | null;
  waitingWorker?: ServiceWorker | null;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  remoteVersion,
  waitingWorker,
}) => {
  const [updating, setUpdating] = useState(false);

  const handleUpdateNow = async () => {
    if (updating) return;
    setUpdating(true);
    await applyAppUpdate(waitingWorker);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 inset-x-0 z-[110] bg-gradient-to-r from-[#fe2c55] via-[#9333ea] to-[#2563eb] text-white shadow-xl border-b border-white/20"
    >
      <div className="max-w-5xl mx-auto px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0 text-white" />
          <p className="text-xs sm:text-sm font-extrabold tracking-tight truncate">
            New Update Available - Update Now
            {remoteVersion ? (
              <span className="ml-1.5 font-semibold text-white/90 text-[11px] sm:text-xs">
                (v{remoteVersion})
              </span>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={handleUpdateNow}
          disabled={updating}
          className="min-h-[34px] px-3.5 rounded-lg bg-white text-zinc-950 hover:bg-zinc-100 active:scale-[0.98] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all shadow-md disabled:opacity-80 whitespace-nowrap"
        >
          {updating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Updating...</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Update Now</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
