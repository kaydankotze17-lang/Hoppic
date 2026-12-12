import React, { useState } from 'react';
import { ShieldCheck, X, KeyRound, MailCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { AgeCategory, PrivateAccountDetails } from '../shared/types';

export interface DemoPersona {
  id: string;
  username: string;
  displayName: string;
  role: string;
  creatorStatus: string;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: PrivateAccountDetails) => void;
  founderBootstrapped: boolean;
  isDevMode: boolean;
  demoPersonas: DemoPersona[];
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  founderBootstrapped,
  isDevMode,
  demoPersonas,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'verify'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2fa, setRequires2fa] = useState(false);

  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regAgeCategory, setRegAgeCategory] = useState<AgeCategory>('teen');

  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [devVerifyHint, setDevVerifyHint] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, totpCode }),
      });
      onSuccess(res.user);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.data.requires2fa) {
          setRequires2fa(true);
        }
        if (err.data.needsVerification && typeof err.data.email === 'string') {
          setVerifyEmail(err.data.email);
          setMode('verify');
        }
        setError(err.message);
      } else {
        setError('Unable to sign in.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        email: string;
        devVerificationCode?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: regEmail,
          username: regUsername,
          displayName: regDisplayName,
          password: regPassword,
          ageCategory: regAgeCategory,
        }),
      });
      setVerifyEmail(res.email);
      setDevVerifyHint(res.devVerificationCode || null);
      setNotice(res.message);
      setMode('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        becameFounder: boolean;
        user: PrivateAccountDetails;
      }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail, code: verifyCode }),
      });
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoSignIn(userId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/auth/demo-signin', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="auth-modal-title" className="font-display text-lg font-semibold">
              {mode === 'login' ? 'Sign in to HopPic' : mode === 'register' ? 'Create HopPic Account' : 'Verify Your Email'}
            </h2>
            <p className="text-xs text-[var(--hp-muted)]">
              Server-verified authentication · HTTP-only session cookies
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode switch */}
        {mode !== 'verify' && (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[var(--hp-bg)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-400/30 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface-2)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]">
            {notice}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mt-4 space-y-4">
            <div>
              <label htmlFor="login-identifier" className="block text-xs font-medium text-[var(--hp-muted)]">
                Email or Username
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or username"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[var(--hp-muted)]">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
              />
            </div>
            {requires2fa && (
              <div>
                <label htmlFor="login-totp" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-accent)]">
                  <KeyRound className="h-3.5 w-3.5" />
                  6-Digit 2FA Authenticator Code
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[var(--hp-accent)]/40 bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm text-[var(--hp-text)]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--hp-accent-text)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--hp-muted)]">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-username" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="handle"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="reg-display" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Display Name
                </label>
                <input
                  id="reg-display"
                  type="text"
                  required
                  value={regDisplayName}
                  onChange={(e) => setRegDisplayName(e.target.value)}
                  placeholder="Your Name"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--hp-muted)]">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-age" className="block text-xs font-medium text-[var(--hp-muted)]">
                Private Age Eligibility (Never displayed publicly)
              </label>
              <select
                id="reg-age"
                value={regAgeCategory}
                onChange={(e) => setRegAgeCategory(e.target.value as AgeCategory)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
              >
                <option value="teen">Teen (Private safety eligibility)</option>
                <option value="adult">Adult 18+ (Private safety eligibility)</option>
              </select>
            </div>
            {!founderBootstrapped && (
              <p className="text-xs text-[var(--hp-muted)] leading-relaxed">
                Note: Founder bootstrap runs strictly on the server after email verification against{' '}
                <code className="font-mono-nums text-[var(--hp-text)]">HOPPIC_FOUNDER_EMAIL</code>.
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
            >
              {loading ? 'Creating Account...' : 'Create Account & Verify Email'}
            </button>
          </form>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleVerify} className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3.5 text-xs text-[var(--hp-muted)]">
              <MailCheck className="h-4 w-4 shrink-0 text-[var(--hp-accent)] mt-0.5" />
              <div>
                Enter the 6-digit verification code for <strong className="text-[var(--hp-text)]">{verifyEmail}</strong>.
                {devVerifyHint && (
                  <div className="mt-1.5 text-[var(--hp-text)]">
                    Local Dev Verification Code:{' '}
                    <span className="font-mono-nums font-semibold text-[var(--hp-accent)]">{devVerifyHint}</span>
                  </div>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="verify-code" className="block text-xs font-medium text-[var(--hp-muted)]">
                Verification Code
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="6-digit code"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="min-h-[44px] rounded-xl border border-white/10 px-4 text-sm text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                {loading ? 'Verifying...' : 'Verify & Activate'}
              </button>
            </div>
          </form>
        )}

        {/* Explicitly labelled Development Demo Test Personas (never includes Founder) */}
        {isDevMode && demoPersonas.length > 0 && (
          <div className="mt-6 border-t border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--hp-muted)]">
              <ShieldCheck className="h-4 w-4 text-[var(--hp-accent)]" />
              <span>Local Beta Test Accounts (Demo Mode Only)</span>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {demoPersonas.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoSignIn(p.id)}
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 py-2 text-left transition-colors hover:border-[var(--hp-accent)]/40 hover:bg-[var(--hp-surface-2)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--hp-text)]">
                      {p.displayName}
                    </div>
                    <div className="text-xs text-[var(--hp-muted)]">
                      @{p.username} · {p.role.replace('_', ' ')}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[var(--hp-accent)]">
                    Switch
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
