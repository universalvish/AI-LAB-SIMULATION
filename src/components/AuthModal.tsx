import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import {
  Loader2,
  Mail,
  MailCheck,
  Lock,
  User as UserIcon,
  X,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import { cn } from '../lib/utils';

type OtpPurpose = 'login' | 'register' | 'admin_login';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onRefreshVerification?: () => Promise<void>;
  requireLoginOtp?: boolean;
  initialMode?: 'login' | 'register';
  adminLoginHint?: boolean;
  onOtpVerified?: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  onRefreshVerification,
  requireLoginOtp = true,
  initialMode = 'login',
  adminLoginHint = false,
  onOtpVerified
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [otpCompletedThisFlow, setOtpCompletedThisFlow] = useState(false);
  const [otpStep, setOtpStep] = useState<{
    email: string;
    senderEmail: string;
    purpose: OtpPurpose;
    welcomeMessage: string;
    expiresAtMs: number;
    postOtpVerifyEmail?: boolean;
    devOtpPreview?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setError(null);
    setOtpCompletedThisFlow(false);
    const current = auth.currentUser;
    if (current && !current.emailVerified && current.email) {
      setPendingVerificationEmail(current.email);
    } else if (
      adminLoginHint &&
      current &&
      current.emailVerified &&
      current.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    ) {
      // Signed in as primary admin email but awaiting Admin OTP verification
      void (async () => {
        try {
          setBusy(true);
          const token = await current.getIdToken();
          const res = await fetch('/api/auth/send-login-otp', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ purpose: 'admin_login' })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setError(data.error || 'Could not send Admin OTP.');
            return;
          }
          const ttlSec = Number(data.expiresInSec || 180);
          setOtpCode('');
          setOtpCooldown(45);
          setOtpSecondsLeft(ttlSec);
          setOtpStep({
            email: data.email || current.email || ADMIN_EMAIL,
            senderEmail: data.senderEmail || 'ailabsimulation.support@gmail.com',
            purpose: 'admin_login',
            welcomeMessage: `Admin OTP verified (${ADMIN_EMAIL})`,
            expiresAtMs: Date.now() + ttlSec * 1000,
            devOtpPreview: data.devOtpPreview
          });
          setInfo(
            data.delivery === 'smtp'
              ? `Admin OTP sent from ${data.senderEmail || 'ailabsimulation.support@gmail.com'} to ${ADMIN_EMAIL} (valid 3 min).`
              : `Enter the 6-digit Admin OTP below (valid for 3 minutes).`
          );
        } catch (err: any) {
          setError(err?.message || 'Could not initiate Admin OTP verification.');
        } finally {
          setBusy(false);
        }
      })();
    }
  }, [isOpen, initialMode, adminLoginHint]);

  React.useEffect(() => {
    if (!otpStep) {
      setOtpSecondsLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((otpStep.expiresAtMs - Date.now()) / 1000));
      setOtpSecondsLeft(remaining);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [otpStep]);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  React.useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  if (!isOpen) return null;

  const beginOtpConfirmation = async (
    userEmail: string,
    welcomeMessage: string,
    purpose: OtpPurpose = 'login',
    postOtpVerifyEmail = false
  ) => {
    const resolvedPurpose: OtpPurpose =
      adminLoginHint || userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase()
        ? 'admin_login'
        : purpose;

    if (!requireLoginOtp && resolvedPurpose !== 'admin_login') {
      await notifySignInEmail();
      onOtpVerified?.();
      onSuccess(welcomeMessage);
      onClose();
      return;
    }

    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      await notifySignInEmail();
      onOtpVerified?.();
      onSuccess(welcomeMessage);
      onClose();
      return;
    }

    const res = await fetch('/api/auth/send-login-otp', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ purpose: resolvedPurpose })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not send 3-minute confirmation OTP.');
    }

    const ttlSec = Number(data.expiresInSec || 180);
    setOtpCode('');
    setOtpCooldown(45);
    setOtpSecondsLeft(ttlSec);
    setOtpStep({
      email: data.email || userEmail,
      senderEmail: data.senderEmail || 'ailabsimulation.support@gmail.com',
      purpose: (data.purpose as OtpPurpose) || resolvedPurpose,
      welcomeMessage,
      expiresAtMs: Date.now() + ttlSec * 1000,
      postOtpVerifyEmail,
      devOtpPreview: data.devOtpPreview
    });
    setInfo(
      data.delivery === 'smtp'
        ? resolvedPurpose === 'admin_login'
          ? `Admin OTP sent from ${data.senderEmail || 'ailabsimulation.support@gmail.com'} to ${data.email || userEmail} (valid 3 min).`
          : `One-time 6-digit OTP sent to ${data.email || userEmail} (valid 3 min).`
        : 'Enter the one-time 6-digit OTP below (valid for 3 minutes).'
    );
  };

  const notifySignInEmail = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/notify-signin', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
    } catch {
      // non-blocking email alert
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const signedEmail = res.user.email || '';
      if (adminLoginHint && signedEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await signOut(auth).catch(() => undefined);
        throw new Error(
          `Admin Panel access is restricted to ${ADMIN_EMAIL}. Signed out non-admin account.`
        );
      }
      await beginOtpConfirmation(
        signedEmail || 'your email',
        `Signed in as ${signedEmail}`,
        adminLoginHint ? 'admin_login' : 'login'
      );
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed or was cancelled.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter your registered email address above, then click Forgot password.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Password reset email sent! Check your inbox and spam folder.');
    } catch (err: any) {
      setError(err?.message || 'Could not send password reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setBusy(false);
          return;
        }
        if (adminLoginHint && email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
          setError(`Admin login is restricted to ${ADMIN_EMAIL}. Switch to standard Login for user accounts.`);
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) });
        }
        await sendEmailVerification(cred.user);
        setResendCooldown(60);
        await beginOtpConfirmation(
          cred.user.email || email.trim(),
          `Account created & verified! Welcome, ${cred.user.displayName || cred.user.email}`,
          'register',
          !cred.user.emailVerified
        );
      } else {
        if (adminLoginHint && email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
          setError(`Admin Panel login is restricted strictly to ${ADMIN_EMAIL}.`);
          setBusy(false);
          return;
        }
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!cred.user.emailVerified) {
          setPendingVerificationEmail(cred.user.email || email.trim());
          setInfo(
            'Your email is not verified yet. Verify via the link in your inbox, or resend a fresh link below.'
          );
        } else {
          await beginOtpConfirmation(
            cred.user.email || email.trim(),
            adminLoginHint
              ? `Admin verified (${cred.user.email})`
              : `Welcome back, ${cred.user.displayName || cred.user.email}`,
            adminLoginHint ? 'admin_login' : 'login'
          );
        }
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication > Sign-in method, or use Google Login.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setError('An account with this email already exists. Switch to Sign In.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setError('Invalid email or password.');
      } else {
        setError(err?.message || 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser || resendingVerify || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setResendingVerify(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setResendCooldown(60);
      setInfo(`Verification email resent to ${auth.currentUser.email}. Check your inbox and spam folder.`);
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        setError('Too many requests. Please wait a minute before resending the verification link.');
      } else {
        setError(err?.message || 'Could not resend verification email.');
      }
    } finally {
      setResendingVerify(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!auth.currentUser || checkingVerify) return;
    setError(null);
    setInfo(null);
    setCheckingVerify(true);
    try {
      if (onRefreshVerification) {
        await onRefreshVerification();
      } else {
        await auth.currentUser.reload();
      }
      const current = auth.currentUser;
      if (current?.emailVerified) {
        setPendingVerificationEmail(null);
        if (otpCompletedThisFlow) {
          await notifySignInEmail();
          onOtpVerified?.();
          onSuccess(`Email verified! Welcome, ${current.displayName || current.email}`);
          onClose();
        } else {
          await beginOtpConfirmation(
            current.email || '',
            `Email verified! Welcome, ${current.displayName || current.email}`,
            adminLoginHint ? 'admin_login' : 'login'
          );
        }
      } else {
        setError('Not verified yet — click the verification link in your email first, then try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not refresh verification status.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleSwitchUnverifiedAccount = async () => {
    setError(null);
    setInfo(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
      if (token) {
        await fetch('/api/auth/logout-otp', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        }).catch(() => undefined);
      }
      await signOut(auth);
    } catch {
      // ignore sign-out error
    }
    setPendingVerificationEmail(null);
    setOtpCompletedThisFlow(false);
    setOtpStep(null);
    setOtpCode('');
    setResendCooldown(0);
    setOtpCooldown(0);
    setOtpSecondsLeft(0);
  };

  const handleResendLoginOtp = async () => {
    if (!otpStep || otpBusy || otpCooldown > 0) return;
    setError(null);
    setInfo(null);
    setOtpBusy(true);
    try {
      await beginOtpConfirmation(
        otpStep.email,
        otpStep.welcomeMessage,
        otpStep.purpose,
        Boolean(otpStep.postOtpVerifyEmail)
      );
    } catch (err: any) {
      setError(err?.message || 'Could not resend OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpStep || otpBusy) return;
    if (otpSecondsLeft <= 0) {
      setError('This 3-minute OTP has expired. Click Resend OTP to get a new code.');
      return;
    }
    const clean = otpCode.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Enter the 6-digit OTP code.');
      return;
    }
    setError(null);
    setOtpBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const res = await fetch('/api/auth/verify-login-otp', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ otp: clean })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'OTP verification failed.');
        return;
      }
      const welcome = otpStep.welcomeMessage;
      const shouldVerifyEmailLink = Boolean(
        otpStep.postOtpVerifyEmail && auth.currentUser && !auth.currentUser.emailVerified
      );
      setOtpStep(null);
      setOtpCode('');
      setOtpCompletedThisFlow(true);
      onOtpVerified?.();

      if (shouldVerifyEmailLink && auth.currentUser?.email) {
        setPendingVerificationEmail(auth.currentUser.email);
        setInfo(
          'One-time 3-minute OTP confirmed! Now click the verification link sent to your inbox and tap "I\'ve Verified" below.'
        );
        return;
      }

      await notifySignInEmail();
      onSuccess(welcome);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md max-h-[92dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-fade-up"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {otpStep
                ? otpStep.purpose === 'admin_login'
                  ? 'Admin Security OTP Verification'
                  : otpStep.purpose === 'register'
                    ? 'Registration OTP Confirmation'
                    : 'Login OTP Confirmation'
                : pendingVerificationEmail
                  ? 'Verify Your Email'
                  : adminLoginHint
                    ? 'Administrator Login'
                    : mode === 'login'
                      ? 'Sign In to AI Lab Builder'
                      : 'Sign Up for AI Lab Builder'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {otpStep
                ? 'One-time 6-digit code valid for 3 minutes'
                : pendingVerificationEmail
                  ? 'One quick step to activate cloud sync & Pro labs'
                  : adminLoginHint
                    ? `OTP is sent from AI Simulation email to ${ADMIN_EMAIL}`
                    : 'Sync saved experiments & unlock Pro lab simulations'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {otpStep ? (
            <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
              <div className={cn(
                'p-4 rounded-2xl border flex items-start gap-3',
                otpStep.purpose === 'admin_login'
                  ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800/80'
                  : 'bg-blue-50/80 dark:bg-sky-950/40 border-blue-200 dark:border-sky-800/80'
              )}>
                <span className={cn(
                  'w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0',
                  otpStep.purpose === 'admin_login' ? 'bg-amber-600' : 'bg-[#2563EB]'
                )}>
                  <KeyRound className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {otpStep.purpose === 'admin_login'
                        ? 'Admin 6-Digit One-Time OTP'
                        : otpStep.purpose === 'register'
                          ? 'Sign-Up 6-Digit One-Time OTP'
                          : 'Login 6-Digit One-Time OTP'}
                    </span>
                    <span className={cn(
                      'font-mono text-xs font-extrabold px-2 py-0.5 rounded-full border',
                      otpSecondsLeft <= 0
                        ? 'bg-red-100 text-red-700 border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
                        : otpSecondsLeft <= 30
                          ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                          : 'bg-white text-[#2563EB] border-blue-200 dark:bg-slate-900 dark:text-sky-300 dark:border-sky-800'
                    )}>
                      {otpSecondsLeft > 0 ? formatCountdown(otpSecondsLeft) : 'Expired'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                    From{' '}
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {otpStep.senderEmail}
                    </span>{' '}
                    &rarr;{' '}
                    <span className="font-mono font-semibold text-[#2563EB] dark:text-sky-400">
                      {otpStep.email}
                    </span>
                    . Single-use code valid for 3 minutes.
                  </p>
                </div>
              </div>

              {otpSecondsLeft <= 0 && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>This 3-minute one-time OTP expired. Click Resend OTP to receive a fresh code.</span>
                </div>
              )}

              {otpStep.devOtpPreview && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-100 flex items-center justify-between gap-2">
                  <span>Local preview OTP (email delivery is not configured):</span>
                  <span className="font-mono font-extrabold text-sm tracking-widest text-[#2563EB] dark:text-yellow-300">
                    {otpStep.devOtpPreview}
                  </span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {info && !error && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{info}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Enter 6-Digit OTP Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full text-center font-mono text-2xl font-extrabold tracking-[0.45em] bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 focus:border-[#2563EB] rounded-xl px-4 py-3 outline-none text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={otpBusy || otpCooldown > 0}
                  onClick={handleResendLoginOtp}
                  className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-55 border-2 border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
                  {otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Resend OTP'}
                </button>

                <button
                  type="submit"
                  disabled={otpBusy || otpCode.length !== 6 || otpSecondsLeft <= 0}
                  className="py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  {otpBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  {otpStep.purpose === 'admin_login'
                    ? 'Confirm OTP & Open Admin'
                    : otpStep.purpose === 'register'
                      ? 'Confirm OTP & Continue'
                      : 'Confirm OTP & Login'}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Need a different account?</span>
                <button
                  type="button"
                  onClick={handleSwitchUnverifiedAccount}
                  className="font-semibold text-[#2563EB] dark:text-sky-400 hover:underline"
                >
                  Switch account
                </button>
              </div>
            </form>
          ) : pendingVerificationEmail ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-blue-50/80 dark:bg-sky-950/40 border border-blue-200 dark:border-sky-800/80 flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Verification link sent
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                    Open the email sent to{' '}
                    <span className="font-mono font-semibold text-[#2563EB] dark:text-sky-400">
                      {pendingVerificationEmail}
                    </span>{' '}
                    (check Spam/Promotions too), click the verification link, then confirm below.
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{info}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={resendingVerify || resendCooldown > 0}
                  onClick={handleResendVerification}
                  className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-55 border-2 border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-all"
                >
                  {resendingVerify ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
                  )}
                  {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend Link'}
                </button>

                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={handleCheckVerified}
                  className="py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
                >
                  {checkingVerify ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  I&apos;ve Verified
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Wrong email address?</span>
                <button
                  type="button"
                  onClick={handleSwitchUnverifiedAccount}
                  className="font-semibold text-[#2563EB] dark:text-sky-400 hover:underline"
                >
                  Use another account
                </button>
              </div>
            </div>
          ) : (
            <>
          {/* Google Login Primary CTA */}
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-[0_3px_0_0_#E2E8F0] dark:shadow-none active:translate-y-[1px] text-sm font-bold text-slate-900 dark:text-white transition-all"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
            Continue with Google (Gmail Auto-Alert)
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span>or email &amp; password</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={cn(
                'py-2 rounded-lg text-xs font-bold transition-all',
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-[#2563EB] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={cn(
                'py-2 rounded-lg text-xs font-bold transition-all',
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-[#2563EB] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB]" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'register' && (
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="w-full bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-10 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {mode === 'register' && (
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  className="w-full bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-3 py-2.5 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            {mode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePasswordReset}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-sm font-bold flex items-center justify-center gap-2 transition-all"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Sign In with Email' : 'Sign Up & Create Account'}
            </button>
          </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
