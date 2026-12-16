import React, { useState } from 'react';
import { sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  CheckCircle2,
  Code2,
  Database,
  Download,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { UserProfileRecord } from '../types';
import { cn } from '../lib/utils';

export interface SecretSlotStatus {
  envVar: string;
  label: string;
  usedFor: string;
  configured: boolean;
}

export interface SystemStatusInfo {
  geminiConfigured: boolean;
  manualTestingMode?: boolean;
  smtpConfigured: boolean;
  websiteGmailMasked: string | null;
  supportEmail?: string;
  adminEmail: string;
  firebaseProjectId: string | null;
  availableModels?: string[];
  secretSlots?: SecretSlotStatus[];
}

interface SettingsOpenSourceViewProps {
  user: User | null;
  profile: UserProfileRecord | null;
  systemStatus: SystemStatusInfo | null;
  backendConnected?: boolean | null;
  firebaseConnected?: boolean | null;
  effectiveDailyLimit?: number;
  onOpenAuth: () => void;
  onRefreshVerification: () => Promise<void>;
  onRecheckConnectivity?: () => Promise<void>;
  onOpenPricing: () => void;
  onDownloadLabSpecSample: () => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SettingsOpenSourceView({
  user,
  profile,
  systemStatus,
  backendConnected = null,
  firebaseConnected = null,
  effectiveDailyLimit,
  onOpenAuth,
  onRefreshVerification,
  onRecheckConnectivity,
  onOpenPricing,
  onDownloadLabSpecSample,
  onNotify
}: SettingsOpenSourceViewProps) {
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [checkingConn, setCheckingConn] = useState(false);


  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onNotify('Verification email resent! Check your inbox.');
    } catch (err: any) {
      onNotify(err?.message || 'Could not resend verification email.', 'error');
    }
  };

  const handleRefreshVerify = async () => {
    setCheckingVerify(true);
    try {
      await onRefreshVerification();
      onNotify(
        auth.currentUser?.emailVerified
          ? 'Email verified! Cloud sync is now active.'
          : 'Not verified yet — click the link in your inbox first.',
        auth.currentUser?.emailVerified ? 'info' : 'error'
      );
    } finally {
      setCheckingVerify(false);
    }
  };

  const usedToday = profile?.aiRequestsToday || 0;

  return (
    <div className="flex-1 w-full bg-slate-50/70 dark:bg-[#0B1120] overflow-y-auto custom-scrollbar">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-up">
        <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Settings, Server Secrets &amp; Open Source
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage your account, inspect connected AI/database/email services, and explore the open MIT LabSpec v1.0 specification.
          </p>
        </div>

        {/* Account & Subscription Section */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 lab-card-elevated space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <UserIcon className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {user ? profile?.displayName || user.displayName || user.email : 'Guest Mode (Local Storage)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {user
                    ? `${user.email} · Free access${
                        typeof effectiveDailyLimit === 'number'
                          ? ` · AI Today: ${usedToday}/${effectiveDailyLimit}`
                          : ''
                      }`
                    : 'Sign in with Google or Email to sync labs in Firebase'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Free features
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
                      if (token) {
                        await fetch('/api/auth/logout-otp', {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}` }
                        }).catch(() => undefined);
                      }
                      await signOut(auth);
                      onNotify('Signed out safely');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <LogOut className="w-3.5 h-3.5 text-[#EF4444]" />
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-bold"
                >
                  Sign In / Register
                </button>
              )}
            </div>
          </div>

          {user && !user.emailVerified && (
            <div className="p-4 rounded-xl bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-300 dark:border-yellow-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-800 dark:text-yellow-100">
                <span className="font-bold">Email Verification Needed:</span> Verify your email via the link sent to your inbox to activate cloud saves.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-semibold text-slate-800"
                >
                  Resend Link
                </button>
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={handleRefreshVerify}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', checkingVerify && 'animate-spin')} />
                  I Verified
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Server-Side Secrets & Integrations Status */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 lab-card-elevated space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#2563EB]" />
                Server API Keys, Connectivity &amp; Integrations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                All private keys (<code className="font-mono">GEMINI_API_KEY</code>,{' '}
                <code className="font-mono">Brevo Email API</code> (or optional SMTP credentials) live exclusively on the server in{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-200">Settings &gt; Secrets</span> — never entered or stored in browser fields.
              </p>
            </div>
            {onRecheckConnectivity && (
              <button
                type="button"
                disabled={checkingConn}
                onClick={async () => {
                  setCheckingConn(true);
                  try {
                    await onRecheckConnectivity();
                    onNotify('Backend and Firestore connectivity rechecked');
                  } finally {
                    setCheckingConn(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#2563EB] shrink-0"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', checkingConn && 'animate-spin')} />
                Recheck Status
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FACC15]" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">Gemini AI Lab Engine</div>
                  <div className="text-[11px] font-mono text-slate-500">GEMINI_API_KEY</div>
                </div>
              </div>
              <span
                className={cn(
                  'text-[11px] font-mono font-bold',
                  systemStatus?.manualTestingMode
                    ? 'text-amber-600'
                    : systemStatus?.geminiConfigured
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                )}
              >
                {systemStatus?.manualTestingMode
                  ? 'PAUSED FOR TESTING'
                  : systemStatus?.geminiConfigured
                    ? 'ACTIVE'
                    : 'SET IN SECRETS'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Database className="w-4 h-4 text-[#2563EB]" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">Firebase Cloud Database</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {systemStatus?.firebaseProjectId || 'Firestore'} ·{' '}
                    {backendConnected === true
                      ? 'Backend API OK'
                      : backendConnected === false
                        ? 'Backend Offline'
                        : 'Checking API'}
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  'text-[11px] font-mono font-bold',
                  firebaseConnected === true
                    ? 'text-emerald-600'
                    : firebaseConnected === false
                      ? 'text-[#EF4444]'
                      : 'text-slate-400'
                )}
              >
                {firebaseConnected === true
                  ? 'CONNECTED'
                  : firebaseConnected === false
                    ? 'UNREACHABLE'
                    : 'CHECKING...'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[#2563EB] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    OTP &amp; Account Emails
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {systemStatus?.supportEmail ||
                      systemStatus?.websiteGmailMasked ||
                      'ailabsimulation.support@gmail.com'}
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  'text-[11px] font-mono font-bold shrink-0',
                  systemStatus?.manualTestingMode
                    ? 'text-amber-600'
                    : systemStatus?.smtpConfigured
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                )}
              >
                {systemStatus?.manualTestingMode
                  ? 'PAUSED FOR TESTING'
                  : systemStatus?.smtpConfigured
                    ? 'ACTIVE'
                    : 'NOT CONFIGURED'}
              </span>
            </div>
          </div>
        </section>

        {/* Open Source MIT License & Architecture */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 lab-card-elevated space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#FEF9C3] border border-[#CA8A04] text-slate-900 flex items-center justify-center">
                <Code2 className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Open Source — MIT License &amp; LabSpec v1.0
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Built on a transparent, deterministic JSON laboratory specification
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/project/download-zip"
                download="AI-Lab-Builder-Project.zip"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Full Project (.zip)
              </a>
              <button
                type="button"
                onClick={onDownloadLabSpecSample}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white hover:border-[#2563EB]"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                Export Active LabSpec JSON
              </button>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
            <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              MIT Open Source License Notice
            </p>
            <p>
              Permission is hereby granted, free of charge, to any educator, student, or developer obtaining a copy of this simulation workspace and LabSpec v1.0 schema to use, copy, modify, merge, publish, and distribute educational simulations freely, subject to preserving attribution notices.
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              All physical laws (Ohm&apos;s Law, RC transients, Pendulum SHM, Hooke&apos;s Law, Projectile Ballistics, PV=nRT, Acid-Base pH, Snell&apos;s Optics, Wave Mechanics &amp; Adaptive STEM equations) run deterministically in TypeScript without eval() or unsafe code execution.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
