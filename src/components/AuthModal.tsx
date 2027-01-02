import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, KeyRound, MailCheck, RefreshCw, X } from 'lucide-react';
import { apiRequest, ApiError, setStoredSessionToken } from '../lib/api';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';
import { CURRENT_POLICY_VERSION, LEGAL_POLICY_DOCUMENTS } from '../shared/platformEngines';
import type { LegalPolicyDocumentId, PrivateAccountDetails } from '../shared/types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: PrivateAccountDetails) => void;
  onRefreshSession: () => Promise<PrivateAccountDetails | null>;
}

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onRefreshSession,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2fa, setRequires2fa] = useState(false);

  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);
  const [policyPreviewDoc, setPolicyPreviewDoc] = useState<LegalPolicyDocumentId | null>(null);

  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fallbackOAuthUrl, setFallbackOAuthUrl] = useState<string | null>(null);
  const [authDiagnostics, setAuthDiagnostics] = useState<{
    googleOAuthEnabled: boolean;
    emailConfigured: boolean;
    missingGoogleKeys: string[];
    oauthRedirectUri: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setAgreedToPolicies(false);
      setPolicyPreviewDoc(null);
      return;
    }
    let cancelled = false;
    void apiRequest<{
      googleOAuthEnabled?: boolean;
      emailConfigured?: boolean;
      missingGoogleKeys?: string[];
      oauthRedirectUri?: string;
    }>('/api/auth/me')
      .then((data) => {
        if (cancelled || !data) return;
        setAuthDiagnostics({
          googleOAuthEnabled: Boolean(data.googleOAuthEnabled),
          emailConfigured: Boolean(data.emailConfigured),
          missingGoogleKeys: Array.isArray(data.missingGoogleKeys) ? data.missingGoogleKeys : [],
          oauthRedirectUri: data.oauthRedirectUri || `${window.location.origin}/auth/callback`,
        });
      })
      .catch(() => {
        // Non-blocking diagnostic check
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    const completeGoogleSignIn = async (token?: string) => {
      stopPolling();
      popupRef.current = null;
      setGoogleLoading(false);
      setFallbackOAuthUrl(null);
      setError(null);
      if (token) {
        setStoredSessionToken(token);
      }
      const user = await onRefreshSession();
      if (user) {
        onSuccess(user);
      }
      onClose();
    };

    const handleMessage = async (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (popupRef.current && event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        await completeGoogleSignIn(typeof event.data?.sessionToken === 'string' ? event.data.sessionToken : undefined);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setGoogleLoading(false);
        setError(event.data.error || 'Google sign-in failed.');
      }
    };

    window.addEventListener('message', handleMessage);

    const handleNativeAuth = async (event: Event) => {
      const custom = event as CustomEvent<{ sessionToken?: string | null; error?: string | null }>;
      const sessionToken = custom.detail?.sessionToken || undefined;
      const authError = custom.detail?.error || undefined;
      if (sessionToken) {
        await completeGoogleSignIn(sessionToken);
      } else if (authError) {
        stopPolling();
        popupRef.current = null;
        setGoogleLoading(false);
        setError(authError);
      }
    };
    window.addEventListener('hoppic-native-auth', handleNativeAuth as EventListener);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('hoppic_oauth_channel');
      channel.onmessage = async (event) => {
        if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
          await completeGoogleSignIn(typeof event.data?.sessionToken === 'string' ? event.data.sessionToken : undefined);
        } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
          stopPolling();
          popupRef.current = null;
          setGoogleLoading(false);
          setError(event.data.error || 'Google sign-in failed.');
        }
      };
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('hoppic-native-auth', handleNativeAuth as EventListener);
      if (channel) channel.close();
      stopPolling();
    };
  }, [onClose, onRefreshSession, onSuccess]);

  if (!isOpen) return null;

  async function handleGoogleSignIn() {
    setError(null);
    setNotice(null);
    setFallbackOAuthUrl(null);
    setGoogleLoading(true);
    const nativeBridge = (
      window as unknown as { HopPicAndroid?: { openAuthTab?: (url: string) => void } }
    ).HopPicAndroid;
    const isNativeAndroid =
      /HopPicAndroid/i.test(navigator.userAgent || '') || Boolean(nativeBridge);

    try {
      const endpoint = isNativeAndroid ? '/api/auth/google/url?client=android' : '/api/auth/google/url';
      const response = await fetch(endpoint, { credentials: 'include' });
      const data = (await response.json()) as {
        url?: string;
        startUrl?: string;
        error?: string;
        redirectUri?: string;
        missingKeys?: string[];
      };
      if (!response.ok || !data.url) {
        setGoogleLoading(false);
        setError(data.error || 'Google Sign-In is unavailable right now.');
        return;
      }

      if (isNativeAndroid) {
        const startUrl = data.startUrl || `${window.location.origin}/auth/google/start?client=android`;
        setFallbackOAuthUrl(startUrl);
        setNotice('Complete Google Sign-In in the browser tab to return straight to the app.');
        setGoogleLoading(false);
        if (nativeBridge && typeof nativeBridge.openAuthTab === 'function') {
          nativeBridge.openAuthTab(startUrl);
        } else {
          window.location.href = startUrl;
        }
        return;
      }

      const popup = window.open(data.url, 'hoppic_google_oauth', 'width=520,height=640');
      if (!popup) {
        setGoogleLoading(false);
        setFallbackOAuthUrl(data.url);
        setError(
          'Your browser blocked the sign-in popup window. Click "Open Google Sign-In" below to continue.',
        );
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setGoogleLoading(false);
        try {
          const user = await onRefreshSession();
          if (user) {
            onSuccess(user);
            onClose();
          }
        } catch {
          // Ignore transient close check error
        }
      }, 500);
    } catch (err) {
      setGoogleLoading(false);
      setError(err instanceof Error ? err.message : 'Unable to start Google Sign-In.');
    }
  }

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
    setWarning(null);
    setNotice(null);
    if (!agreedToPolicies) {
      setError(
        'You must agree to the HopPic Community Guidelines, Terms of Service, and Privacy Policy before creating an account.',
      );
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        email: string;
        delivered?: boolean;
        emailConfigured?: boolean;
        deliveryError?: string | null;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: regEmail,
          username: regUsername,
          displayName: regDisplayName,
          password: regPassword,
          agreedToPolicies: true,
        }),
      });
      setVerifyEmail(res.email);
      if (res.delivered === false) {
        setWarning(res.deliveryError || res.message);
      } else {
        setNotice(res.message);
      }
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
    setNotice(null);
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

  async function handleResendVerification() {
    if (!verifyEmail) return;
    setError(null);
    setWarning(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail }),
      });
      setNotice(res.message);
    } catch (err) {
      setWarning(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  }

  async function handleRequestPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: recoveryEmail }),
      });
      setNotice(res.message);
      setMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request password recovery.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: recoveryEmail,
          code: recoveryCode,
          newPassword,
        }),
      });
      setNotice(res.message);
      setPassword('');
      setRecoveryCode('');
      setNewPassword('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  }

  const titleText =
    mode === 'login'
      ? 'Sign in to HopPic'
      : mode === 'register'
      ? 'Create Account'
      : mode === 'verify'
      ? 'Verify Your Email'
      : mode === 'forgot'
      ? 'Recover Account'
      : 'Reset Password';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-semibold">
              {titleText}
            </h2>
            <p className="text-xs text-[var(--hp-muted)]">
              Sign in with Google or email
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Real Google OAuth 2.0 Sign-In Button */}
        {(mode === 'login' || mode === 'register') && (
          <div className="mt-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="flex min-h-[44px] w-full items-center justify-center gap-3 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-sm font-medium text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)] disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{googleLoading ? 'Waiting for Google...' : 'Continue with Google'}</span>
            </button>

            {fallbackOAuthUrl && (
              <a
                href={fallbackOAuthUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                <ExternalLink className="h-4 w-4" />
                Open Google Sign-In
              </a>
            )}

            {authDiagnostics && !authDiagnostics.googleOAuthEnabled && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--hp-muted)]">
                Google OAuth setup pending on this server ({authDiagnostics.missingGoogleKeys.join(', ')}).
                Authorized redirect URI: <span className="font-mono text-[var(--hp-text)]">{authDiagnostics.oauthRedirectUri}</span>
              </p>
            )}

            <div className="my-4 flex items-center gap-3 text-xs text-[var(--hp-muted)]">
              <div className="h-px flex-1 bg-[var(--hp-border)]" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-[var(--hp-border)]" />
            </div>
          </div>
        )}

        {/* Mode switch */}
        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--hp-bg)] p-1 border border-[var(--hp-border)]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setWarning(null);
              }}
              className={`min-h-[38px] rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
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
                setWarning(null);
              }}
              className={`min-h-[38px] rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: 'var(--hp-danger-bg)',
              borderColor: 'var(--hp-danger-border)',
              color: 'var(--hp-danger-text)',
            }}
            className="mt-4 rounded-lg border px-3.5 py-2.5 text-sm"
          >
            {error}
          </div>
        )}
        {warning && (
          <div
            role="status"
            className="mt-4 space-y-2 rounded-lg border border-amber-400/45 bg-amber-500/12 px-3.5 py-3 text-xs leading-relaxed text-amber-100"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <p className="font-semibold text-amber-200">Account saved — email code pending</p>
                <p className="mt-1 text-amber-100/90">{warning}</p>
              </div>
            </div>
            {authDiagnostics?.googleOAuthEnabled && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading}
                className="inline-flex min-h-[36px] items-center justify-center gap-2 rounded-md border border-amber-300/40 bg-amber-400/15 px-3 font-semibold text-amber-100 hover:bg-amber-400/25"
              >
                Continue with Google Instead
              </button>
            )}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]">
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
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode('forgot');
                  }}
                  className="text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
              />
            </div>
            {requires2fa && (
              <div>
                <label htmlFor="login-totp" className="flex items-center gap-1.5 text-xs font-medium text-[var(--hp-text)]">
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
                  className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm text-[var(--hp-text)]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--hp-accent-text)] transition-opacity hover:opacity-90 disabled:opacity-60"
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
                className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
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
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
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
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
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
                className="mt-1 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--hp-muted)]">
              All new accounts start in standard safety mode. Adult 18+ communities unlock later inside Profile Settings using human-reviewed Selfie + ID checks (never AI, never sold or shared).
            </div>

            <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3 space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[var(--hp-text)]">
                <input
                  id="reg-policy-agree"
                  type="checkbox"
                  checked={agreedToPolicies}
                  onChange={(e) => setAgreedToPolicies(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--hp-accent)]"
                />
                <span>
                  I agree to HopPic&apos;s{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setPolicyPreviewDoc((curr) => (curr === 'guidelines' ? null : 'guidelines'))
                    }
                    className="font-semibold text-[var(--hp-text)] underline decoration-white/40 underline-offset-2 hover:decoration-white"
                  >
                    Community Guidelines
                  </button>
                  ,{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setPolicyPreviewDoc((curr) => (curr === 'terms' ? null : 'terms'))
                    }
                    className="font-semibold text-[var(--hp-text)] underline decoration-white/40 underline-offset-2 hover:decoration-white"
                  >
                    Terms of Service
                  </button>
                  , and{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setPolicyPreviewDoc((curr) => (curr === 'privacy' ? null : 'privacy'))
                    }
                    className="font-semibold text-[var(--hp-text)] underline decoration-white/40 underline-offset-2 hover:decoration-white"
                  >
                    Privacy Policy
                  </button>{' '}
                  <span className="text-[var(--hp-muted)]">(v{CURRENT_POLICY_VERSION})</span>.
                </span>
              </label>

              {policyPreviewDoc && (() => {
                const doc = LEGAL_POLICY_DOCUMENTS.find((d) => d.id === policyPreviewDoc);
                if (!doc) return null;
                return (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3 text-[11px] space-y-2">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--hp-border)] pb-1.5">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--hp-text)]">
                        <FileText className="h-3.5 w-3.5 text-[var(--hp-muted)]" />
                        {doc.title} ({doc.lastUpdated})
                      </span>
                      <button
                        type="button"
                        onClick={() => setPolicyPreviewDoc(null)}
                        className="text-[10px] text-[var(--hp-muted)] hover:text-[var(--hp-text)] underline"
                      >
                        Hide
                      </button>
                    </div>
                    {doc.sections.map((sec) => (
                      <div key={sec.heading} className="space-y-0.5">
                        <div className="font-semibold text-[var(--hp-text)]">{sec.heading}</div>
                        <p className="text-[var(--hp-muted)]">{sec.summary}</p>
                        <ul className="list-disc pl-4 text-[var(--hp-text)]/85 space-y-0.5">
                          {sec.points.slice(0, 2).map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <button
              type="submit"
              disabled={loading || !agreedToPolicies}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--hp-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{loading ? 'Creating Account...' : 'Agree & Create Account'}</span>
            </button>
          </form>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleVerify} className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs text-[var(--hp-muted)]">
              <MailCheck className="h-4 w-4 shrink-0 text-[var(--hp-text)] mt-0.5" />
              <div>
                Check the inbox (and spam folder) for <strong className="text-[var(--hp-text)]">{verifyEmail}</strong> and enter the
                6-digit verification code. Codes expire after 15 minutes and are strictly single-use.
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
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="min-h-[44px] rounded-lg border border-[var(--hp-border)] px-3.5 text-sm text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] px-3.5 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resending ? 'Sending...' : 'Resend Code'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                {loading ? 'Verifying...' : 'Verify & Activate'}
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleRequestPasswordReset} className="mt-4 space-y-4">
            <p className="text-xs text-[var(--hp-muted)] leading-relaxed">
              Enter your account email to receive a single-use 6-digit recovery code. Google-only accounts should use
              Continue with Google.
            </p>
            <div>
              <label htmlFor="recovery-email" className="block text-xs font-medium text-[var(--hp-muted)]">
                Account Email
              </label>
              <input
                id="recovery-email"
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
                className="min-h-[44px] rounded-lg border border-[var(--hp-border)] px-4 text-sm text-[var(--hp-muted)]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                {loading ? 'Sending...' : 'Send Recovery Code'}
              </button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
            <div>
              <label htmlFor="reset-code" className="block text-xs font-medium text-[var(--hp-muted)]">
                6-Digit Recovery Code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                required
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="123456"
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm"
              />
            </div>
            <div>
              <label htmlFor="reset-new-password" className="block text-xs font-medium text-[var(--hp-muted)]">
                New Password (min 8 characters)
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('forgot')}
                className="min-h-[44px] rounded-lg border border-[var(--hp-border)] px-4 text-sm text-[var(--hp-muted)]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
