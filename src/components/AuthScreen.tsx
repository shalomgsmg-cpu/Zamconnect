import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
  Wrench,
  KeyRound,
  X,
} from 'lucide-react';
import {
  sanitizeUserError,
  sendPasswordReset,
  signInWithEmail,
  signUpWithProfile,
} from '../lib/supabase.ts';

interface AuthScreenProps {
  maintenanceMode?: boolean;
  onAuthenticated: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  maintenanceMode = false,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError('');
    setInfoMessage('');
  };

  const openForgotPopup = () => {
    setForgotEmail(email.trim());
    setForgotError('');
    setForgotSent(false);
    setForgotOpen(true);
  };

  const handleSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotSending) return;
    setForgotError('');
    setForgotSent(false);

    const trimmed = forgotEmail.trim();
    if (!trimmed) {
      setForgotError('Please enter your email address.');
      return;
    }

    setForgotSending(true);
    try {
      await sendPasswordReset(trimmed);
      setForgotSent(true);
    } catch (err) {
      setForgotError(
        sanitizeUserError(
          err,
          false,
          'Could not send password reset email. Please check your email and try again.'
        )
      );
    } finally {
      setForgotSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        const result = await signUpWithProfile({
          fullName,
          username,
          email,
          password,
        });
        if (result.needsEmailConfirmation) {
          setInfoMessage(
            'Account created. Check your email to confirm your address, then log in.'
          );
          setMode('login');
          setPassword('');
          return;
        }
        onAuthenticated();
      } else {
        await signInWithEmail(email, password);
        onAuthenticated();
      }
    } catch (err) {
      setError(
        sanitizeUserError(
          err,
          false,
          'Authentication failed. Please check your details and try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white flex flex-col">
      <div className="flex-1 w-full flex flex-col lg:grid lg:grid-cols-12">
        {/* Left Brand Showcase (desktop) */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between p-12 border-r border-white/10 bg-[#101014]">
        <div className="text-2xl font-extrabold tracking-tight text-white">
          ZamConnect
        </div>

        <div className="max-w-md">
          <h1 className="text-4xl font-extrabold tracking-tight leading-tight text-white text-balance">
            Watch and share short videos with everyone on ZamConnect.
          </h1>
          <p className="text-base text-zinc-400 mt-4 leading-relaxed">
            Create your profile, post clips straight from your gallery, and connect
            with creators across the feed.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <span>Videos</span>
          <span aria-hidden="true">·</span>
          <span>Creators</span>
          <span aria-hidden="true">·</span>
          <span>Instant Sharing</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 lg:col-span-6 flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          {/* Mobile Brand Wordmark */}
          <div className="lg:hidden mb-8 text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              ZamConnect
            </h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Sign in to watch and post videos
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            className="grid grid-cols-2 p-1 rounded-xl bg-[#141417] border border-white/10 mb-6"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              {mode === 'login'
                ? 'Log in with your email and password.'
                : 'Pick a username and start sharing videos.'}
            </p>
          </div>

          {maintenanceMode && (
            <div className="mb-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
              <Wrench className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                ZamConnect is updating, please come back soon. Admin access remains open.
              </span>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-200 flex items-start gap-2.5 break-words">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === 'signup' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-fullname"
                    className="text-sm font-semibold text-zinc-200"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={submitting}
                    placeholder="Chileshe Mwewa"
                    className="w-full min-h-[46px] rounded-xl bg-[#141417] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-username"
                    className="text-sm font-semibold text-zinc-200"
                  >
                    Username
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={submitting}
                    placeholder="chileshe_zm"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="w-full min-h-[46px] rounded-xl bg-[#141417] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                  />
                </div>
              </>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-email"
                className="text-sm font-semibold text-zinc-200"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full min-h-[46px] rounded-xl bg-[#141417] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="text-sm font-semibold text-zinc-200"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={openForgotPopup}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#fe2c55] hover:text-[#ff4d73] hover:underline cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Forgot Password?</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full min-h-[46px] rounded-xl bg-[#141417] border border-white/10 pl-4 pr-12 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full min-h-[48px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {mode === 'login' ? 'Logging in...' : 'Creating account...'}
                  </span>
                </>
              ) : (
                <span>{mode === 'login' ? 'Log In' : 'Create Account'}</span>
              )}
            </button>
          </form>

          <p className="text-center text-sm text-zinc-400 mt-6">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
              className="text-white font-semibold hover:underline cursor-pointer"
            >
              {mode === 'login' ? 'Sign Up' : 'Log In'}
            </button>
          </p>
        </div>
      </div>
      </div>

      {/* Footer Copyright */}
      <footer className="w-full py-4 px-4 text-center text-[11px] leading-relaxed text-zinc-500 border-t border-white/10 bg-[#09090b]">
        <p>© 2026 Zam Connect - Created and Owned by Shalom Lung&apos;anda, Lusaka, Zambia</p>
        <p>31 December 2026 - All Rights Reserved</p>
      </footer>

      {/* Reset Password Popup Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reset Password"
          onClick={() => !forgotSending && setForgotOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#141417] border border-white/10 p-5 text-white flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#fe2c55]" />
                <h3 className="text-lg font-bold text-white">Reset Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                disabled={forgotSending}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Enter the email linked to your ZamConnect account and we will send
              you a password reset link.
            </p>

            {forgotError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2 break-words">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotSent ? (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-4 text-sm text-emerald-200 flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-white">Check your email!</p>
                    <p className="text-xs text-emerald-200/85 mt-1">
                      We sent a password reset link to {forgotEmail.trim()}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
                >
                  Back to Log In
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendReset} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="forgot-email"
                    className="text-xs font-semibold text-zinc-300"
                  >
                    Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (forgotError) setForgotError('');
                    }}
                    disabled={forgotSending}
                    placeholder="Your email"
                    autoComplete="email"
                    className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                  />
                </div>

                <div className="flex items-center gap-2.5 mt-1">
                  <button
                    type="button"
                    disabled={forgotSending}
                    onClick={() => setForgotOpen(false)}
                    className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotSending || !forgotEmail.trim()}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {forgotSending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <span>Send Reset Link</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
