import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Check,
  Copy,
  CreditCard,
  Download,
  FlaskConical,
  KeyRound,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  AccessKeyRecord,
  AccessKeyScopeUse,
  AiModelChoice,
  PaymentRecord,
  PlatformConfigRecord,
  PracticalRecord,
  SiteControlConfig,
  SubscriptionGrantRecord,
  SubscriptionPlan,
  UserProfileRecord,
  UserRole
} from '../types';
import { PRESET_SPECS } from '../shared/presetSpecs';
import { LAB_LANGUAGES } from '../shared/languages';
import {
  adminCreateAccessKey,
  adminDeleteAccessKey,
  adminRecordManualPayment,
  adminRevokeOrDeleteGrant,
  adminSaveSubscriptionGrant,
  adminToggleAccessKeyActive,
  adminUpdateUserSubscription,
  DEFAULT_PLATFORM_CONFIG,
  isPrimaryAdminUser,
  isUserProActive,
  loadAdminDashboardData,
  savePlatformConfig
} from '../lib/firestoreStore';
import { SystemStatusInfo } from './SettingsOpenSourceView';
import { cn } from '../lib/utils';

type AdminTab = 'overview' | 'site_controls' | 'api_keys' | 'subscriptions' | 'records';

interface AdminDashboardViewProps {
  currentUser: User;
  systemStatus: SystemStatusInfo | null;
  siteConfig: SiteControlConfig;
  onConfigUpdated: (next: PlatformConfigRecord) => void;
  onSiteConfigUpdated: (next: SiteControlConfig) => void;
  onOpenPractical: (record: PracticalRecord) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const SCOPE_LABELS: Record<AccessKeyScopeUse, string> = {
  experiment_generation: 'AI Experiment Generation',
  lab_assistant: 'Lab Guide Assistant',
  classroom_batch: 'Classroom Batch Labs',
  data_export: 'Report & Data Export',
  full_stem_suite: 'Full STEM Suite'
};

const MODEL_OPTIONS: { value: AiModelChoice; label: string }[] = [
  { value: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Fast Interactive)' },
  { value: 'gemini-4-neon', label: 'gemini-4-neon (Advanced STEM)' },
  { value: 'gemini-4-carbon', label: 'gemini-4-carbon (Deep Reasoning)' },
  { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (High Throughput)' }
];

export function AdminDashboardView({
  currentUser,
  systemStatus,
  siteConfig,
  onConfigUpdated,
  onSiteConfigUpdated,
  onOpenPractical,
  onNotify
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [practicals, setPracticals] = useState<PracticalRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [accessKeys, setAccessKeys] = useState<AccessKeyRecord[]>([]);
  const [grants, setGrants] = useState<SubscriptionGrantRecord[]>([]);
  const [configForm, setConfigForm] = useState<PlatformConfigRecord>(DEFAULT_PLATFORM_CONFIG);
  const [siteForm, setSiteForm] = useState<SiteControlConfig>(siteConfig);
  const [savingSiteForm, setSavingSiteForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  useEffect(() => {
    setSiteForm(siteConfig);
  }, [siteConfig]);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'pro_monthly' | 'free' | 'inactive'>('all');
  const [expSearch, setExpSearch] = useState('');

  // Scoped Access Key creation state
  const [keyLabel, setKeyLabel] = useState('');
  const [keyScopeUse, setKeyScopeUse] = useState<AccessKeyScopeUse>('experiment_generation');
  const [keyPlanTier, setKeyPlanTier] = useState<SubscriptionPlan>('pro_monthly');
  const [keyDailyLimit, setKeyDailyLimit] = useState(100);
  const [keyValidDays, setKeyValidDays] = useState(30);
  const [keyAssignedEmail, setKeyAssignedEmail] = useState('');
  const [customApiKey, setCustomApiKey] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedToken, setRevealedToken] = useState<{ label: string; token: string } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Grant subscription form state
  const [grantEmail, setGrantEmail] = useState('');
  const [grantName, setGrantName] = useState('');
  const [grantPlan, setGrantPlan] = useState<SubscriptionPlan>('pro_monthly');
  const [grantDays, setGrantDays] = useState(30);
  const [grantQuota, setGrantQuota] = useState(-1);
  const [grantNotes, setGrantNotes] = useState('');
  const [savingGrant, setSavingGrant] = useState(false);

  // Edit User Subscription Modal state
  const [editingUser, setEditingUser] = useState<UserProfileRecord | null>(null);
  const [editPlan, setEditPlan] = useState<SubscriptionPlan>('free');
  const [editPlanStatus, setEditPlanStatus] = useState<'active' | 'inactive' | 'expired'>('active');
  const [editDurationDays, setEditDurationDays] = useState(30);
  const [editQuotaOverride, setEditQuotaOverride] = useState(-1);
  const [editNotes, setEditNotes] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editResetToday, setEditResetToday] = useState(false);
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [manualAmountInr, setManualAmountInr] = useState(299);
  const [manualRefId, setManualRefId] = useState('');

  const fetchAll = async () => {
    setLoading(true);
    try {
      const data = await loadAdminDashboardData();
      setUsers(data.users);
      setPracticals(data.practicals);
      setPayments(data.payments);
      setAccessKeys(data.accessKeys);
      setGrants(data.subscriptionGrants);
      setConfigForm(data.platformConfig);
    } catch (err: any) {
      onNotify(err?.message || 'Admin query failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSavePlatformConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingConfig(true);
    try {
      const saved = await savePlatformConfig(currentUser, {
        createLabModel: configForm.createLabModel,
        tutorModel: configForm.tutorModel,
        freeDailyAiLimit: configForm.freeDailyAiLimit,
        proDailyAiLimit: configForm.proDailyAiLimit,
        allowFreeAiCreate: configForm.allowFreeAiCreate,
        maintenanceMode: configForm.maintenanceMode,
        manualTestingMode: configForm.manualTestingMode,
        announcementText: configForm.announcementText
      });
      setConfigForm(saved);
      onConfigUpdated(saved);
      onNotify('Platform configuration & API usage policies saved!');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save platform config.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveSiteControls = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSiteForm(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/admin/site-config', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(siteForm)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || 'Could not save site controls.', 'error');
        return;
      }
      setSiteForm(data);
      onSiteConfigUpdated(data);
      onNotify('All website content, simulation showcase, OTP & plan controls updated live!');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update site controls.', 'error');
    } finally {
      setSavingSiteForm(false);
    }
  };

  const toggleFeaturedSim = (modelId: string) => {
    setSiteForm(prev => {
      const exists = prev.featuredSimIds.includes(modelId);
      const next = exists
        ? prev.featuredSimIds.filter(id => id !== modelId)
        : [...prev.featuredSimIds, modelId];
      return { ...prev, featuredSimIds: next.length > 0 ? next : [modelId] };
    });
  };

  const toggleEnabledLanguage = (code: string) => {
    setSiteForm(prev => {
      const current = prev.enabledLanguages || LAB_LANGUAGES.map(l => l.code);
      const exists = current.includes(code);
      const next = exists ? current.filter(c => c !== code) : [...current, code];
      return {
        ...prev,
        enabledLanguages: next.length > 0 ? next : ['en']
      };
    });
  };

  const handleSendTestEmail = async () => {
    setTestingEmail(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/admin/test-email', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || 'Could not send test email.', 'error');
        return;
      }
      onNotify(`Test alert sent from ${data.from} to ${data.to}`);
    } catch (err: any) {
      onNotify(err?.message || 'Test email request failed.', 'error');
    } finally {
      setTestingEmail(false);
    }
  };

  const activeSubscribedUsers = users.filter(u => isUserProActive(u));

  useEffect(() => {
    if (activeSubscribedUsers.length === 0) {
      if (keyAssignedEmail) setKeyAssignedEmail('');
      return;
    }
    const stillValid = activeSubscribedUsers.some(
      u => u.email.toLowerCase() === keyAssignedEmail.toLowerCase()
    );
    if (!stillValid) {
      setKeyAssignedEmail(activeSubscribedUsers[0].email);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users]);

  const handleCreateAccessKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyLabel.trim()) {
      onNotify('Enter a clear label for this API key.', 'error');
      return;
    }
    const targetUser = activeSubscribedUsers.find(
      u => u.email.toLowerCase() === keyAssignedEmail.trim().toLowerCase()
    );
    if (!targetUser) {
      onNotify('Only users with an active subscription can be assigned an API key.', 'error');
      return;
    }
    setCreatingKey(true);
    try {
      const { record, rawTokenOnce } = await adminCreateAccessKey({
        label: keyLabel,
        scopeUse: keyScopeUse,
        planTier: keyPlanTier,
        dailyLimit: keyDailyLimit,
        assignedEmail: targetUser.email,
        validDays: keyValidDays,
        targetUser,
        customRawKey: customApiKey
      });
      setAccessKeys(prev => [record, ...prev]);
      setRevealedToken({ label: record.label, token: rawTokenOnce });
      setCopiedToken(false);
      setKeyLabel('');
      setCustomApiKey('');
      onNotify(`Added API key for active subscriber ${targetUser.email}`);
    } catch (err: any) {
      onNotify(err?.message || 'Could not add API key.', 'error');
    } finally {
      setCreatingKey(false);
    }
  };

  const notifySubscriptionEmail = async (payload: {
    recipientEmail: string;
    recipientName?: string;
    plan: SubscriptionPlan;
    expiresAtMs: number;
    source: 'grant' | 'manual_payment';
    amountInr?: number;
    referenceId?: string;
  }) => {
    try {
      const token = await currentUser.getIdToken();
      await fetch('/api/subscription/notify', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
    } catch {
      // non-blocking email notification
    }
  };

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantEmail.trim() || !grantEmail.includes('@')) {
      onNotify('Enter a valid email address for the subscription grant.', 'error');
      return;
    }
    setSavingGrant(true);
    try {
      const matchedUser =
        users.find(u => u.email.toLowerCase() === grantEmail.trim().toLowerCase()) || null;
      const savedGrant = await adminSaveSubscriptionGrant({
        adminUser: currentUser,
        email: grantEmail,
        displayName: grantName,
        plan: grantPlan,
        durationDays: grantDays,
        dailyAiLimitOverride: grantQuota,
        notes: grantNotes,
        existingUser: matchedUser
      });
      await notifySubscriptionEmail({
        recipientEmail: savedGrant.email,
        recipientName: savedGrant.displayName,
        plan: savedGrant.plan,
        expiresAtMs: savedGrant.expiresAtMs,
        source: 'grant'
      });
      setGrantEmail('');
      setGrantName('');
      setGrantNotes('');
      onNotify(
        matchedUser
          ? `Updated ${matchedUser.email} to ${grantPlan} immediately!`
          : 'Pre-registration subscription grant saved!'
      );
      await fetchAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not save subscription grant.', 'error');
    } finally {
      setSavingGrant(false);
    }
  };

  const openEditUserModal = (u: UserProfileRecord) => {
    setEditingUser(u);
    setEditPlan(u.plan);
    setEditPlanStatus(u.planStatus);
    setEditDurationDays(30);
    setEditQuotaOverride(typeof u.dailyAiLimitOverride === 'number' ? u.dailyAiLimitOverride : -1);
    setEditNotes(u.adminNotes || '');
    setEditRole(u.role);
    setEditResetToday(false);
    setManualAmountInr(299);
    setManualRefId('');
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUserEdit(true);
    try {
      const expiresAtMs =
        editPlan === 'free'
          ? 0
          : Date.now() + Math.max(1, editDurationDays) * 24 * 60 * 60 * 1000;

      await adminUpdateUserSubscription({
        adminUser: currentUser,
        targetUser: editingUser,
        plan: editPlan,
        planStatus: editPlanStatus,
        planExpiresAtMs: expiresAtMs,
        dailyAiLimitOverride: editQuotaOverride,
        adminNotes: editNotes,
        role: editRole,
        resetTodayQuota: editResetToday
      });
      onNotify(`Saved subscription changes for ${editingUser.email}`);
      setEditingUser(null);
      await fetchAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update user record.', 'error');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleRecordManualPayment = async () => {
    if (!editingUser) return;
    setSavingUserEdit(true);
    try {
      const refId = manualRefId || `adm_${Date.now().toString(36)}`;
      const days = editDurationDays || 30;
      await adminRecordManualPayment({
        targetUser: editingUser,
        amountInr: manualAmountInr,
        referenceId: refId,
        durationDays: days
      });
      await notifySubscriptionEmail({
        recipientEmail: editingUser.email,
        recipientName: editingUser.displayName,
        plan: 'pro_monthly',
        expiresAtMs: Date.now() + Math.max(1, days) * 24 * 60 * 60 * 1000,
        source: 'manual_payment',
        amountInr: manualAmountInr,
        referenceId: refId
      });
      onNotify(`Recorded ₹${manualAmountInr} manual payment & activated Pro for ${editingUser.email}`);
      setEditingUser(null);
      await fetchAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not record payment.', 'error');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const exportPaymentsCSV = () => {
    const headers = ['PaymentID', 'OrderID', 'UserEmail', 'Plan', 'AmountINR', 'Status'];
    const rows = payments.map(p =>
      [p.razorpayPaymentId, p.razorpayOrderId, p.userEmail, p.planId, p.amountInr, p.status].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai_lab_payments_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Payments ledger exported as CSV');
  };

  const filteredUsers = users.filter(u => {
    const matchesText =
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.displayName.toLowerCase().includes(userSearch.toLowerCase());
    if (!matchesText) return false;
    if (userFilter === 'pro_monthly') return isUserProActive(u);
    if (userFilter === 'free') return u.plan === 'free';
    if (userFilter === 'inactive') return u.planStatus !== 'active' || (u.plan === 'pro_monthly' && !isUserProActive(u));
    return true;
  });

  const filteredPracticals = practicals.filter(
    p =>
      p.title.toLowerCase().includes(expSearch.toLowerCase()) ||
      String(p.subject).toLowerCase().includes(expSearch.toLowerCase()) ||
      String(p.ownerEmail || '').toLowerCase().includes(expSearch.toLowerCase())
  );

  const proCount = users.filter(u => isUserProActive(u)).length;
  const totalRevenue = payments
    .filter(p => p.status === 'captured')
    .reduce((acc, p) => acc + (p.amountInr || 0), 0);

  const domainCounts = practicals.reduce<Record<string, number>>((acc, p) => {
    const key = String(p.subject || 'physics');
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="flex-1 w-full bg-white dark:bg-[#0B1120] overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Top Admin Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#EF4444] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </span>
              Admin Command Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage API key routing &amp; quotas, student subscriptions, grants, payments, and live platform settings.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchAll}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-bold"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              Sync Database
            </button>
          </div>
        </div>

        {/* Clean Tab Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'overview', label: 'Overview & Announcements', icon: Activity },
            { id: 'site_controls', label: 'Site, Plans & Info Controls', icon: Sliders },
            { id: 'api_keys', label: 'API Keys & Usage Rules', icon: KeyRound },
            { id: 'subscriptions', label: 'Subscriptions & Users', icon: Users },
            { id: 'records', label: 'Experiments & Payments', icon: FlaskConical }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as AdminTab)}
                className={cn(
                  'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all',
                  activeTab === tab.id
                    ? 'bg-[#2563EB] text-white shadow-[0_2px_0_0_#1E40AF]'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#2563EB]'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1B: FULL SITE, PLANS, SIMULATIONS & OTP CONTROLS */}
        {activeTab === 'site_controls' && (
          <form onSubmit={handleSaveSiteControls} className="space-y-6">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#2563EB]" />
                    Full Website, Plans, Featured Simulations &amp; OTP Control
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Edit website titles, usage guide, support email, free access limits, featured simulations, and OTP login enforcement.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingSiteForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-bold shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSiteForm ? 'Saving...' : 'Publish All Changes'}
                </button>
              </div>

              {/* Branding & Support Email */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Website Name
                  </label>
                  <input
                    type="text"
                    value={siteForm.siteName}
                    onChange={e => setSiteForm(prev => ({ ...prev, siteName: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Public Support Email
                  </label>
                  <input
                    type="email"
                    value={siteForm.supportEmail}
                    onChange={e => setSiteForm(prev => ({ ...prev, supportEmail: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    value={siteForm.heroTitle}
                    onChange={e => setSiteForm(prev => ({ ...prev, heroTitle: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    About Section Title
                  </label>
                  <input
                    type="text"
                    value={siteForm.aboutTitle}
                    onChange={e => setSiteForm(prev => ({ ...prev, aboutTitle: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hero Subtitle
                  </label>
                  <input
                    type="text"
                    value={siteForm.heroSubtitle}
                    onChange={e => setSiteForm(prev => ({ ...prev, heroSubtitle: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    About AI Simulation Lab Description
                  </label>
                  <textarea
                    rows={2}
                    value={siteForm.aboutDescription}
                    onChange={e => setSiteForm(prev => ({ ...prev, aboutDescription: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    How to Use Steps (one step per line)
                  </label>
                  <textarea
                    rows={4}
                    value={siteForm.howToUseSteps.join('\n')}
                    onChange={e =>
                      setSiteForm(prev => ({
                        ...prev,
                        howToUseSteps: e.target.value.split('\n')
                      }))
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Security & Visibility Toggles */}
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Login OTP Check</div>
                    <div className="text-[11px] text-slate-500">Require 6-digit OTP on login</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={siteForm.requireLoginOtp}
                    onChange={e => setSiteForm(prev => ({ ...prev, requireLoginOtp: e.target.checked }))}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Show Lab Info &amp; Showcase</div>
                    <div className="text-[11px] text-slate-500">Show sims, guide &amp; plans below</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={siteForm.showInfoShowcase}
                    onChange={e => setSiteForm(prev => ({ ...prev, showInfoShowcase: e.target.checked }))}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Header Admin Button</div>
                    <div className="text-[11px] text-slate-500">Keep Admin button in top bar</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={siteForm.showAdminButton}
                    onChange={e => setSiteForm(prev => ({ ...prev, showAdminButton: e.target.checked }))}
                    className="w-4 h-4 accent-[#EF4444]"
                  />
                </label>
              </div>

              {/* Multi-Language Lab Explanation & Report Controls */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Lab Explanation &amp; Report Languages ({(siteForm.enabledLanguages || ['en']).length} enabled)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Set the default lab explanation language and choose which languages users can select for explanations and experiment reports.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={siteForm.defaultLanguage || 'en'}
                      onChange={e =>
                        setSiteForm(prev => ({ ...prev, defaultLanguage: e.target.value }))
                      }
                      className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold outline-none focus:border-[#2563EB]"
                    >
                      {LAB_LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.code}>
                          Default: {lang.name} ({lang.nativeName})
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={siteForm.allowUserLanguageSelection !== false}
                        onChange={e =>
                          setSiteForm(prev => ({
                            ...prev,
                            allowUserLanguageSelection: e.target.checked
                          }))
                        }
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                      Allow User Selection
                    </label>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {LAB_LANGUAGES.map(lang => {
                    const active = (siteForm.enabledLanguages || LAB_LANGUAGES.map(l => l.code)).includes(
                      lang.code
                    );
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => toggleEnabledLanguage(lang.code)}
                        className={cn(
                          'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all',
                          active
                            ? 'bg-[#2563EB] text-white border-[#1E40AF]'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        )}
                      >
                        {lang.name} ({lang.nativeName})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Featured Simulations Picker */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Featured Simulations on Website ({siteForm.featuredSimIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2">
                  {PRESET_SPECS.map(preset => {
                    const selected = siteForm.featuredSimIds.includes(preset.simulation.modelId);
                    return (
                      <button
                        key={preset.labId}
                        type="button"
                        onClick={() => toggleFeaturedSim(preset.simulation.modelId)}
                        className={cn(
                          'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all',
                          selected
                            ? 'bg-[#2563EB] text-white border-[#1E40AF]'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        )}
                      >
                        {preset.labName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Free Trial & Monthly Plan Controls */}
              <div className="grid md:grid-cols-2 gap-5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="p-4 rounded-2xl bg-yellow-50/50 dark:bg-yellow-950/20 border border-yellow-300/70 dark:border-yellow-800/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Free Trial Controls
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={siteForm.freeTrialEnabled}
                        onChange={e =>
                          setSiteForm(prev => ({ ...prev, freeTrialEnabled: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#CA8A04]"
                      />
                      Enabled
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Trial Plan Title
                      </label>
                      <input
                        type="text"
                        value={siteForm.freeTrialTitle}
                        onChange={e => setSiteForm(prev => ({ ...prev, freeTrialTitle: e.target.value }))}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Trial Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={siteForm.freeTrialDays}
                        onChange={e =>
                          setSiteForm(prev => ({ ...prev, freeTrialDays: Number(e.target.value) }))
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Trial AI Daily Limit
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={siteForm.freeTrialDailyAiLimit}
                        onChange={e =>
                          setSiteForm(prev => ({
                            ...prev,
                            freeTrialDailyAiLimit: Number(e.target.value)
                          }))
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Trial Description
                      </label>
                      <textarea
                        rows={2}
                        value={siteForm.freeTrialDescription}
                        onChange={e =>
                          setSiteForm(prev => ({ ...prev, freeTrialDescription: e.target.value }))
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </form>
        )}

        {/* TAB 1: OVERVIEW & SITE ANNOUNCEMENTS */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#2563EB]" /> Registered Users
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                  {users.length}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {grants.filter(g => g.status === 'active').length} active grants
                </div>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#CA8A04]" /> Pro Monthly Users
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#CA8A04] mt-1">
                  {proCount}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {accessKeys.filter(k => k.active).length} active access keys
                </div>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-[#2563EB]" /> Cloud Experiments
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#2563EB] mt-1">
                  {practicals.length}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {Object.keys(domainCounts).length} STEM domains active
                </div>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#EF4444]" /> Captured Revenue
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#EF4444] mt-1">
                  ₹{totalRevenue}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {payments.length} transaction records
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              {/* Announcement & Maintenance Controls */}
              <form
                onSubmit={handleSavePlatformConfig}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#2563EB]" />
                    Site Announcement &amp; Live Status
                  </h2>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] text-xs font-bold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingConfig ? 'Saving...' : 'Save Live'}
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Public Workspace Banner (leave blank to hide)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={configForm.announcementText}
                    onChange={e =>
                      setConfigForm(prev => ({ ...prev, announcementText: e.target.value }))
                    }
                    placeholder="e.g. Chemistry & Optics simulations now unlocked for all students!"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Manual Testing Mode
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Temporarily blocks Gemini AI, email OTP, and external paid API calls
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={configForm.manualTestingMode}
                    onChange={e =>
                      setConfigForm(prev => ({ ...prev, manualTestingMode: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#F59E0B]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Maintenance Mode
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Pauses non-admin workspace access during maintenance updates
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={configForm.maintenanceMode}
                    onChange={e =>
                      setConfigForm(prev => ({ ...prev, maintenanceMode: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#EF4444]"
                  />
                </label>
              </form>

              {/* Domain Usage & Server Integration Health */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  STEM Domain Distribution
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {Object.entries(domainCounts).map(([domain, count]) => (
                    <div
                      key={domain}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="text-[11px] capitalize text-slate-500">{domain}</div>
                      <div className="text-lg font-bold font-mono text-[#2563EB]">{count}</div>
                    </div>
                  ))}
                  {Object.keys(domainCounts).length === 0 && (
                    <div className="col-span-full text-xs text-slate-400">
                      No cloud experiments recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: API KEYS & USAGE POLICIES */}
        {activeTab === 'api_keys' && (
          <div className="space-y-6">
            {/* 1. Server Secret Slots (Read-Only Secrets + Editable AI Use Routing) */}
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#2563EB]" />
                    Server Provider Secrets &amp; Their Use
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Upstream provider keys live exclusively in server <span className="font-semibold text-slate-800 dark:text-slate-200">Settings &gt; Secrets</span> (never entered or stored in browser fields).
                  </p>
                </div>

                <div className="space-y-2.5">
                  {(systemStatus?.secretSlots || []).map(slot => (
                    <div
                      key={slot.envVar}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {slot.label}
                        </div>
                        <div className="text-[11px] font-mono text-[#2563EB] truncate">
                          {slot.envVar}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{slot.usedFor}</div>
                      </div>
                      <span
                        className={cn(
                          'text-[11px] font-mono font-bold shrink-0',
                          slot.configured ? 'text-emerald-600' : 'text-amber-600'
                        )}
                      >
                        {slot.configured ? 'ACTIVE' : 'SET IN SECRETS'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                      Website Mailer:{' '}
                      <span className="font-mono text-[#2563EB]">
                        {systemStatus?.supportEmail || 'ailabsimulation.support@gmail.com'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {systemStatus?.smtpConfigured
                        ? `Ready to send OTP and account emails & notify ${systemStatus.adminEmail}`
                        : 'Configure BREVO_API_KEY and EMAIL_FROM, or SMTP_USER and SMTP_PASS, to activate email delivery.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={testingEmail}
                    onClick={handleSendTestEmail}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shrink-0 disabled:opacity-60"
                  >
                    {testingEmail ? 'Sending...' : 'Send Test Alert'}
                  </button>
                </div>
              </div>

              {/* 2. Per-Use AI Routing & Plan Quotas */}
              <form
                onSubmit={handleSavePlatformConfig}
                className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-[#CA8A04]" />
                      AI Model Routing &amp; Daily Usage Quotas
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Control which Gemini model runs per feature and set daily AI generation limits.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] text-xs font-bold shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingConfig ? 'Saving...' : 'Apply Rules'}
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      Experiment Creation Model
                    </label>
                    <select
                      value={configForm.createLabModel}
                      onChange={e =>
                        setConfigForm(prev => ({
                          ...prev,
                          createLabModel: e.target.value as AiModelChoice
                        }))
                      }
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                    >
                      {MODEL_OPTIONS.map(m => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      Lab Guide Tutor &amp; Edit Model
                    </label>
                    <select
                      value={configForm.tutorModel}
                      onChange={e =>
                        setConfigForm(prev => ({
                          ...prev,
                          tutorModel: e.target.value as AiModelChoice
                        }))
                      }
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                    >
                      {MODEL_OPTIONS.map(m => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      Free Tier Daily AI Limit
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={configForm.freeDailyAiLimit}
                      onChange={e =>
                        setConfigForm(prev => ({
                          ...prev,
                          freeDailyAiLimit: Number(e.target.value)
                        }))
                      }
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      Pro Monthly Daily AI Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={configForm.proDailyAiLimit}
                      onChange={e =>
                        setConfigForm(prev => ({
                          ...prev,
                          proDailyAiLimit: Number(e.target.value)
                        }))
                      }
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Allow Free AI Create
                    </span>
                    <input
                      type="checkbox"
                      checked={configForm.allowFreeAiCreate}
                      onChange={e =>
                        setConfigForm(prev => ({ ...prev, allowFreeAiCreate: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#2563EB]"
                    />
                  </label>
                </div>
              </form>
            </div>

            {/* 3. Admin-Only: Add & Manage API Keys for Active-Subscription Users */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#EF4444]" />
                    Add API Key for Active Subscriber (Admin Only)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Only Administrators can add, pause, or delete API keys, and keys can only be assigned to a particular user whose subscription is currently active. Only SHA-256 digests are stored in Firestore.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                  {activeSubscribedUsers.length} active subscriber{activeSubscribedUsers.length === 1 ? '' : 's'}
                </span>
              </div>

              {activeSubscribedUsers.length === 0 && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-amber-900 dark:text-amber-100">
                    <span className="font-bold">No active subscribers yet:</span> Activate a user&apos;s subscription under{' '}
                    <span className="font-semibold">Subscriptions &amp; Users</span> before adding an API key for them.
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('subscriptions')}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold shrink-0"
                  >
                    Go to Subscriptions
                  </button>
                </div>
              )}

              {revealedToken && (
                <div className="p-4 rounded-xl bg-yellow-50 dark:bg-yellow-950/30 border-2 border-[#CA8A04] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-yellow-100">
                      Copy New Key Now (&ldquo;{revealedToken.label}&rdquo;) — shown once:
                    </div>
                    <div className="font-mono text-xs font-bold text-[#2563EB] break-all">
                      {revealedToken.token}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(revealedToken.token);
                        setCopiedToken(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold"
                    >
                      {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedToken ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevealedToken(null)}
                      className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateAccessKey} className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <select
                  required
                  value={keyAssignedEmail}
                  onChange={e => setKeyAssignedEmail(e.target.value)}
                  disabled={activeSubscribedUsers.length === 0}
                  className="sm:col-span-2 lg:col-span-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium outline-none focus:border-[#2563EB] disabled:opacity-60"
                >
                  {activeSubscribedUsers.length === 0 ? (
                    <option value="">No user with active subscription available</option>
                  ) : (
                    activeSubscribedUsers.map(u => (
                      <option key={u.uid} value={u.email}>
                        {u.displayName} ({u.email}) — Active Subscription
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  required
                  value={keyLabel}
                  onChange={e => setKeyLabel(e.target.value)}
                  placeholder="Key Label (e.g. Lab Key - Student A)"
                  className="lg:col-span-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={creatingKey || activeSubscribedUsers.length === 0}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white border border-[#1E40AF] text-xs font-bold"
                >
                  {creatingKey ? 'Adding...' : '+ Add API Key'}
                </button>
                <select
                  value={keyScopeUse}
                  onChange={e => setKeyScopeUse(e.target.value as AccessKeyScopeUse)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                >
                  {Object.entries(SCOPE_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={keyDailyLimit}
                  onChange={e => setKeyDailyLimit(Number(e.target.value))}
                  placeholder="Daily limit"
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                />
                <select
                  value={keyValidDays}
                  onChange={e => setKeyValidDays(Number(e.target.value))}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                >
                  <option value={30}>Expires in 30 Days</option>
                  <option value={90}>Expires in 90 Days</option>
                  <option value={365}>Expires in 1 Year</option>
                  <option value={0}>No Expiration</option>
                </select>
                <input
                  type="text"
                  value={customApiKey}
                  onChange={e => setCustomApiKey(e.target.value)}
                  placeholder="Optional custom API key (min 12 chars, or leave blank to auto-generate)"
                  className="sm:col-span-2 lg:col-span-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                />
              </form>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-mono">
                    <tr>
                      <th className="px-4 py-2.5">Label &amp; Prefix</th>
                      <th className="px-4 py-2.5">Assigned Active User</th>
                      <th className="px-4 py-2.5">Scope / Use</th>
                      <th className="px-4 py-2.5">Daily Cap</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {accessKeys.map(k => (
                      <tr key={k.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900 dark:text-white">{k.label}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {k.keyPrefix}••••••••
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {k.assignedEmail || 'Unassigned'}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[#2563EB]">
                          {SCOPE_LABELS[k.scopeUse] || k.scopeUse}
                        </td>
                        <td className="px-4 py-2.5 font-mono">{k.dailyLimit}/day</td>
                        <td className="px-4 py-2.5 font-mono font-bold">
                          <span className={k.active ? 'text-emerald-600' : 'text-slate-400'}>
                            {k.active ? 'ACTIVE' : 'PAUSED'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await adminToggleAccessKeyActive(k.id, !k.active);
                              onNotify(k.active ? 'Access key paused' : 'Access key activated');
                              await fetchAll();
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                          >
                            {k.active ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminDeleteAccessKey(k.id);
                              onNotify('Access key deleted');
                              await fetchAll();
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EF4444]"
                            aria-label="Delete key"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {accessKeys.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                          No scoped access keys issued yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SUBSCRIPTIONS & USER MANAGEMENT */}
        {activeTab === 'subscriptions' && (
          <div className="space-y-6">
            {/* Add / Grant Subscription to Any Email */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#2563EB]" />
                  Add or Grant User Subscription
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upgrade an existing user immediately OR pre-assign a Pro Monthly subscription for an email before their first sign-in.
                </p>
              </div>

              <form onSubmit={handleCreateGrant} className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <input
                  type="email"
                  required
                  value={grantEmail}
                  onChange={e => setGrantEmail(e.target.value)}
                  placeholder="Student/Teacher Gmail"
                  className="lg:col-span-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  value={grantName}
                  onChange={e => setGrantName(e.target.value)}
                  placeholder="Display Name (optional)"
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                />
                <select
                  value={grantPlan}
                  onChange={e => setGrantPlan(e.target.value as SubscriptionPlan)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                >
                  <option value="pro_monthly">Pro Monthly</option>
                  <option value="free">Free Tier</option>
                </select>
                <select
                  value={grantDays}
                  onChange={e => setGrantDays(Number(e.target.value))}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                >
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={365}>1 Year</option>
                  <option value={0}>No Expiry</option>
                </select>
                <button
                  type="submit"
                  disabled={savingGrant}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] text-xs font-bold"
                >
                  {savingGrant ? 'Saving...' : '+ Add Subscription'}
                </button>
                <input
                  type="number"
                  min={-1}
                  max={100000}
                  value={grantQuota}
                  onChange={e => setGrantQuota(Number(e.target.value))}
                  placeholder="Custom AI limit (-1 = default)"
                  className="lg:col-span-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  value={grantNotes}
                  onChange={e => setGrantNotes(e.target.value)}
                  placeholder="Admin note (e.g. Scholarship / Workshop Batch)"
                  className="lg:col-span-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
                />
              </form>
            </section>

            {/* User Directory & Inline Plan Controls */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mr-2">
                    Users ({filteredUsers.length})
                  </h2>
                  {(['all', 'pro_monthly', 'free', 'inactive'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize',
                        userFilter === f
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      )}
                    >
                      {f.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search email or name..."
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-mono">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role &amp; Provider</th>
                      <th className="px-4 py-3">Subscription</th>
                      <th className="px-4 py-3">AI Usage Today</th>
                      <th className="px-4 py-3">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map(u => {
                      const defaultCap =
                        u.plan === 'pro_monthly'
                          ? configForm.proDailyAiLimit
                          : configForm.freeDailyAiLimit;
                      const cap =
                        typeof u.dailyAiLimitOverride === 'number' && u.dailyAiLimitOverride >= 0
                          ? u.dailyAiLimitOverride
                          : defaultCap;
                      return (
                        <tr key={u.uid}>
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {u.displayName}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <span
                              className={
                                u.role === 'admin'
                                  ? 'text-[#EF4444] font-bold'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {u.role}
                            </span>{' '}
                            <span className="text-slate-400">· {u.provider}</span>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <div
                              className={cn(
                                'font-bold',
                                u.plan === 'pro_monthly' ? 'text-[#2563EB]' : 'text-slate-500'
                              )}
                            >
                              {u.plan} ({u.planStatus})
                            </div>
                            {u.planExpiresAtMs > 0 && (
                              <div className="text-[10px] text-slate-400">
                                Exp {new Date(u.planExpiresAtMs).toLocaleDateString()}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            {u.aiRequestsToday || 0} / {cap}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#2563EB] text-[11px] font-bold"
                              >
                                <Settings2 className="w-3.5 h-3.5 text-[#2563EB]" />
                                Manage
                              </button>
                              {isUserProActive(u) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKeyAssignedEmail(u.email);
                                    setActiveTab('api_keys');
                                    onNotify(`Selected active subscriber ${u.email} for API key`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] border border-[#CA8A04] text-slate-900 text-[11px] font-bold"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  + API Key
                                </button>
                              ) : (
                                <span
                                  title="Activate subscription first to assign an API key"
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-[10px] font-mono text-slate-400"
                                >
                                  Sub Required
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                          No matching users found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Email Subscription Grants Registry */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-bold text-slate-900 dark:text-white">
                Issued Email Subscription Grants ({grants.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-mono">
                    <tr>
                      <th className="px-4 py-2.5">Recipient</th>
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-4 py-2.5">Custom AI Cap</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {grants.map(g => (
                      <tr key={g.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900 dark:text-white">{g.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {g.email} {g.notes ? `· ${g.notes}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#2563EB]">{g.plan}</td>
                        <td className="px-4 py-2.5 font-mono">
                          {g.dailyAiLimitOverride >= 0 ? `${g.dailyAiLimitOverride}/day` : 'Default'}
                        </td>
                        <td className="px-4 py-2.5 font-mono uppercase">
                          <span className={g.status === 'active' ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                            {g.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 flex items-center gap-2">
                          {g.status === 'active' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminRevokeOrDeleteGrant(g.id, false, users);
                                onNotify('Grant revoked and linked users reverted');
                                await fetchAll();
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                            >
                              Revoke
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await adminRevokeOrDeleteGrant(g.id, true, users);
                              onNotify('Grant removed and linked users reverted');
                              await fetchAll();
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EF4444]"
                            aria-label="Delete grant"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {grants.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                          No email subscription grants created yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: EXPERIMENTS & LEGACY PAYMENT RECORDS */}
        {activeTab === 'records' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  All User Experiments ({filteredPracticals.length})
                </div>
                <input
                  type="text"
                  value={expSearch}
                  onChange={e => setExpSearch(e.target.value)}
                  placeholder="Filter experiments..."
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1 text-xs outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto custom-scrollbar">
                {filteredPracticals.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPractical(p)}
                    className="w-full text-left px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-900/60 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {p.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {p.ownerEmail || 'local'} · {p.subject} · {p.spec.simulation.modelId}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[#2563EB] shrink-0">
                      Open
                    </span>
                  </button>
                ))}
                {filteredPracticals.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No matching cloud experiments found.
                  </div>
                )}
              </div>
            </section>

            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Online &amp; Manual Payments ({payments.length})
                </div>
                <button
                  type="button"
                  disabled={payments.length === 0}
                  onClick={exportPaymentsCSV}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5 text-[#2563EB]" /> CSV
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto custom-scrollbar">
                {payments.map(pay => (
                  <div key={pay.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                        {pay.userEmail}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {pay.razorpayPaymentId} · {pay.razorpayOrderId}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-[#2563EB]">₹{pay.amountInr}</div>
                      <div className="text-[10px] font-mono uppercase text-emerald-600">{pay.status}</div>
                    </div>
                  </div>
                ))}
                {payments.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No transactions recorded yet.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Edit User Subscription & Manual Payment Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingUser(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Manage Subscription: {editingUser.displayName}
                </h3>
                <p className="text-xs font-mono text-slate-500">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUserEdit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Subscription Plan
                  </label>
                  <select
                    value={editPlan}
                    onChange={e => setEditPlan(e.target.value as SubscriptionPlan)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="free">Free Student</option>
                    <option value="pro_monthly">Pro Monthly</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plan Status
                  </label>
                  <select
                    value={editPlanStatus}
                    onChange={e =>
                      setEditPlanStatus(e.target.value as 'active' | 'inactive' | 'expired')
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive / Suspended</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pro Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={editDurationDays}
                    onChange={e => setEditDurationDays(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Daily AI Limit (-1 = Default)
                  </label>
                  <input
                    type="number"
                    min={-1}
                    max={100000}
                    value={editQuotaOverride}
                    onChange={e => setEditQuotaOverride(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {isPrimaryAdminUser(currentUser) &&
                editingUser.email.toLowerCase() !== currentUser.email?.toLowerCase() && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Access Role (Primary Admin Control)
                    </label>
                    <select
                      value={editRole}
                      onChange={e => setEditRole(e.target.value as UserRole)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="student">Student</option>
                      <option value="admin">Co-Admin (Full Dashboard)</option>
                    </select>
                  </div>
                )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Admin Notes
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  placeholder="Optional note about this account..."
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={editResetToday}
                  onChange={e => setEditResetToday(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                Reset user&apos;s AI usage count for today ({editingUser.aiRequestsToday || 0} used)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUserEdit}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] text-xs font-bold"
                >
                  {savingUserEdit ? 'Saving...' : 'Save Account Changes'}
                </button>
              </div>

              {/* Quick Manual Payment Receipt Entry */}
              <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Or Record Offline / Manual Payment &amp; Activate Pro
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={manualAmountInr}
                    onChange={e => setManualAmountInr(Number(e.target.value))}
                    placeholder="Amount INR"
                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={manualRefId}
                    onChange={e => setManualRefId(e.target.value)}
                    placeholder="UPI / Receipt Ref"
                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={savingUserEdit}
                    onClick={handleRecordManualPayment}
                    className="px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] text-xs font-bold"
                  >
                    Log &amp; Pro
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
