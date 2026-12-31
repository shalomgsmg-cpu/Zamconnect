import React, { useEffect, useRef, useState } from 'react';
import { LogIn, CheckCircle2 } from 'lucide-react';

interface LogoutAnimationScreenProps {
  username: string;
  onGoToLogin: () => void;
}

const FLOATING_HEARTS: {
  id: number;
  left: string;
  bottom: string;
  size: string;
  delay: string;
  duration: string;
  drift: string;
  emoji: string;
}[] = [
  { id: 1, left: '10%', bottom: '6%', size: 'text-xl', delay: '0s', duration: '3.1s', drift: '18px', emoji: '❤️' },
  { id: 2, left: '22%', bottom: '2%', size: 'text-lg', delay: '0.45s', duration: '3.4s', drift: '-22px', emoji: '💖' },
  { id: 3, left: '34%', bottom: '8%', size: 'text-base', delay: '0.9s', duration: '2.9s', drift: '14px', emoji: '💗' },
  { id: 4, left: '48%', bottom: '1%', size: 'text-2xl', delay: '0.2s', duration: '3.6s', drift: '-16px', emoji: '❤️' },
  { id: 5, left: '62%', bottom: '7%', size: 'text-lg', delay: '0.65s', duration: '3.2s', drift: '20px', emoji: '💜' },
  { id: 6, left: '74%', bottom: '3%', size: 'text-xl', delay: '0.35s', duration: '3.5s', drift: '-24px', emoji: '💖' },
  { id: 7, left: '86%', bottom: '9%', size: 'text-base', delay: '1.05s', duration: '3.0s', drift: '16px', emoji: '💗' },
  { id: 8, left: '16%', bottom: '-2%', size: 'text-base', delay: '1.25s', duration: '3.3s', drift: '24px', emoji: '💕' },
  { id: 9, left: '81%', bottom: '-1%', size: 'text-lg', delay: '1.4s', duration: '3.2s', drift: '-18px', emoji: '❤️' },
];

export const LogoutAnimationScreen: React.FC<LogoutAnimationScreenProps> = ({
  username,
  onGoToLogin,
}) => {
  const [exiting, setExiting] = useState(false);
  const [stayingLoggedOut, setStayingLoggedOut] = useState(false);
  const autoTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const clearTimers = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  };

  const triggerSmoothExit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onGoToLogin();
    }, 430);
  };

  useEffect(() => {
    autoTimerRef.current = window.setTimeout(() => {
      if (!finishedRef.current) {
        triggerSmoothExit();
      }
    }, 2000);

    return () => {
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStayLoggedOut = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setStayingLoggedOut(true);
  };

  const cleanUsername = username.trim().replace(/^@+/, '') || 'friend';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Logging out of ZamConnect"
      className={`fixed inset-0 z-[120] overflow-hidden bg-[#09090b] text-white flex flex-col items-center justify-center px-6 select-none ${
        exiting ? 'animate-logout-out pointer-events-none' : 'animate-logout-in'
      }`}
    >
      {/* Subtle ambient background glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-[#fe2c55]/20 via-[#8b5cf6]/18 to-[#3b82f6]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full bg-[#fe2c55]/12 blur-3xl"
      />

      {/* Floating hearts */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {FLOATING_HEARTS.map((heart) => (
          <span
            key={heart.id}
            style={
              {
                left: heart.left,
                bottom: heart.bottom,
                animationDelay: heart.delay,
                '--heart-duration': heart.duration,
                '--heart-drift': heart.drift,
              } as React.CSSProperties
            }
            className={`absolute ${heart.size} animate-logout-heart drop-shadow-[0_0_12px_rgba(254,44,85,0.45)]`}
          >
            {heart.emoji}
          </span>
        ))}
      </div>

      {/* Main animated card content */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full">
        {/* Bouncing / Floating ZamConnect Logo */}
        <div className="animate-logout-logo mb-6">
          <div className="relative w-24 h-24 rounded-3xl p-[3px] bg-gradient-to-tr from-[#fe2c55] via-[#a855f7] to-[#3b82f6] shadow-[0_14px_45px_rgba(254,44,85,0.35)]">
            <div className="w-full h-full rounded-[21px] bg-[#101014] flex flex-col items-center justify-center">
              <span className="text-4xl font-black tracking-tighter leading-none bg-gradient-to-tr from-[#fe2c55] via-[#d946ef] to-[#3b82f6] bg-clip-text text-transparent">
                Z
              </span>
              <span className="text-[9px] font-extrabold tracking-[0.18em] uppercase text-zinc-400 mt-0.5">
                ZAM
              </span>
            </div>
          </div>
        </div>

        {/* Brand wordmark */}
        <p
          className="animate-logout-slide-up text-xs font-extrabold uppercase tracking-[0.26em] text-zinc-400 mb-3"
          style={{ animationDelay: '60ms' }}
        >
          ZamConnect
        </p>

        {/* Primary farewell message */}
        <h1
          className="animate-logout-slide-up text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight text-balance"
          style={{ animationDelay: '160ms' }}
        >
          See you soon, {cleanUsername}!{' '}
          <span className="animate-logout-wave ml-0.5" aria-hidden="true">
            👋
          </span>
        </h1>

        {/* Secondary warm message */}
        <p
          className="animate-logout-slide-up mt-3 text-base sm:text-lg font-medium text-zinc-300"
          style={{ animationDelay: '340ms' }}
        >
          Come back anytime 😉
        </p>

        {stayingLoggedOut && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 animate-logout-slide-up">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>You are safely logged out</span>
          </div>
        )}

        {/* Action buttons */}
        <div
          className="animate-logout-slide-up mt-8 flex flex-wrap items-center justify-center gap-3 w-full"
          style={{ animationDelay: '480ms' }}
        >
          <button
            type="button"
            onClick={triggerSmoothExit}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#fe2c55] to-[#e11d48] hover:from-[#ff3f66] hover:to-[#f43f5e] text-white text-sm font-extrabold shadow-lg shadow-[#fe2c55]/30 inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            <span>Log Back In</span>
          </button>

          <button
            type="button"
            onClick={handleStayLoggedOut}
            disabled={stayingLoggedOut}
            className={`min-h-[46px] px-6 rounded-xl border text-sm font-bold inline-flex items-center justify-center transition-all cursor-pointer whitespace-nowrap ${
              stayingLoggedOut
                ? 'bg-white/5 border-white/15 text-zinc-400 cursor-default'
                : 'bg-white/10 hover:bg-white/15 border-white/15 text-white active:scale-[0.98]'
            }`}
          >
            <span>Stay Logged Out</span>
          </button>
        </div>

        {/* Auto-redirect progress line */}
        {!stayingLoggedOut && (
          <div
            className="animate-logout-slide-up mt-7 w-44 h-1 rounded-full bg-white/10 overflow-hidden"
            style={{ animationDelay: '180ms' }}
            aria-hidden="true"
          >
            <div className="h-full w-full bg-gradient-to-r from-[#fe2c55] via-[#a855f7] to-[#3b82f6] animate-logout-progress" />
          </div>
        )}
      </div>
    </div>
  );
};
