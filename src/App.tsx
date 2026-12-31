import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  RotateCcw,
  FileText,
  Save,
  CheckCircle2,
  Search,
  Moon,
  Sun,
  Play,
  Pause,
  AlertTriangle,
  Download,
  MessageSquare,
  ChevronDown,
  BookOpen,
  Trash2,
  Menu,
  X,
  Sparkles,
  Layers,
  Table2,
  Undo2,
  Redo2,
  Plus,
  Link2,
  ShieldCheck,
  PlayCircle,
  Eye,
  EyeOff,
  User as UserIcon,
  Settings,
  LogIn,
  Megaphone,
  Mail,
  Clock,
  Copy,
  Globe,
  Printer,
  Loader2
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import {
  AuditRecord,
  ComponentType,
  LabPosition,
  LabSpec,
  PatchOperation,
  PlatformConfigRecord,
  PracticalRecord,
  SiteControlConfig,
  UserProfileRecord,
  UserTrialStatus
} from './types';
import {
  getLanguageOption,
  LAB_LANGUAGES,
  LabLanguageCode,
  REPORT_LABELS_BY_LANG
} from './shared/languages';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { cn } from './lib/utils';
import { PracticalHistory } from './PracticalHistory';
import { savePractical } from './lib/storage';
import { auth, testConnection } from './lib/firebase';
import {
  DEFAULT_PLATFORM_CONFIG,
  ensureUserProfile,
  incrementUserAiUsage,
  isUserProActive,
  isVerifiedAdminUser,
  loadPlatformConfig,
  loadUserProfile,
  savePracticalRecordCloud
} from './lib/firestoreStore';
import { ChatPanel } from './ChatPanel';
import { HERO_PRESET_SPECS, OHMS_LAW_SPEC, PRESET_SPECS } from './shared/presetSpecs';
import { APPROVED_MODELS, METADATA_CATALOGUE } from './shared/metadataCatalogue';
import { generateCharacteristicSeries } from './shared/simulationEngine';
import {
  applyValidatedPatch,
  runStatePreservationTestSuite,
  validatePatch,
  VerificationTestResult
} from './shared/patchEngine';
import { enforceLabQualityHarness } from './shared/labQualityHarness';
import { LabStageRenderer } from './components/LabStageRenderer';
import { ExperimentCartoonPicture } from './components/ExperimentIllustration';
import { HeroBrandLogo, WebsiteLogoMark } from './components/BrandLogo';
import { AuthModal } from './components/AuthModal';
import { PricingView } from './components/PricingView';
import {
  SettingsOpenSourceView,
  SystemStatusInfo
} from './components/SettingsOpenSourceView';
import { AdminDashboardView } from './components/AdminDashboardView';

type ThemeMode = 'light' | 'dark';
type AppView = 'lab' | 'history' | 'pricing' | 'settings' | 'admin';

const WORKSPACE_TABS = [
  'Simulation',
  'Theory & Aim',
  'Procedure',
  'Observations',
  'Calculations',
  'Viva Prep',
  'LabSpec & Audit'
] as const;

type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

const PRESET_SHORT_META: Record<string, { shortTitle: string; accent: string }> = {
  ohms_law: { shortTitle: "Ohm's Circuit", accent: 'border-yellow-400 bg-yellow-50/60' },
  rc_circuit: { shortTitle: 'RC Capacitor', accent: 'border-blue-500 bg-blue-50/60' },
  pendulum: { shortTitle: 'Swing Pendulum', accent: 'border-red-400 bg-red-50/60' },
  spring_mass: { shortTitle: 'Bouncy Spring', accent: 'border-blue-500 bg-blue-50/60' },
  projectile: { shortTitle: 'Rocket Launch', accent: 'border-red-400 bg-red-50/60' }
};

const DEFAULT_SITE_CONFIG: SiteControlConfig = {
  siteName: 'AI Lab Builder',
  heroTitle: 'Virtual Science & Simulation Lab',
  heroSubtitle:
    'Generate any physics, chemistry, optics, circuits, or rocket experiment with AI and adjust real-time controls safely.',
  aboutTitle: 'About AI Simulation Lab & How It Works',
  aboutDescription:
    'AI Lab Builder combines deterministic STEM physics, chemistry, optics, and electrical circuit engines with Gemini AI so students and teachers can build, wire, test, and export interactive experiments in seconds.',
  howToUseSteps: [
    'Pick a ready simulation below or type any science topic in the AI Lab prompt bar.',
    'Drag and wire circuit components on the interactive stage and tune live sliders.',
    'Watch real-time output meters and characteristic graphs update deterministically.',
    'Click Record Reading to build your observation table and export PDF, CSV, Excel, or ZIP.'
  ],
  supportEmail: 'ailabsimulation.support@gmail.com',
  featuredSimIds: [
    'ohms_law',
    'rc_circuit',
    'pendulum',
    'projectile',
    'acid_base_titration',
    'optics_refraction'
  ],
  showInfoShowcase: true,
  showAdminButton: true,
  requireLoginOtp: true,
  freeTrialEnabled: true,
  freeTrialDays: 2,
  freeTrialDailyAiLimit: 25,
  freeTrialTitle: '2-Day Free Pro Trial',
  freeTrialDescription:
    'Try unlimited all-domain STEM simulations, adaptive AI Lab Guide, and full PDF/ZIP exports free for 2 days.',
  defaultLanguage: 'en',
  enabledLanguages: LAB_LANGUAGES.map(l => l.code),
  allowUserLanguageSelection: true
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    localStorage.removeItem('synapselab-theme');
    const saved = localStorage.getItem('ailab-theme-v2');
    return saved === 'dark' ? 'dark' : 'light';
  });

  // LabSpec Versioned State + Undo/Redo Stacks + Audit Log
  const [labSpec, setLabSpec] = useState<LabSpec>(OHMS_LAW_SPEC);
  const [pastSpecs, setPastSpecs] = useState<LabSpec[]>([]);
  const [futureSpecs, setFutureSpecs] = useState<LabSpec[]>([]);
  const [auditLog, setAuditLog] = useState<AuditRecord[]>([
    {
      operationId: 'op_init_01',
      timestamp: Date.now(),
      operation: 'CREATE_LAB',
      summary: `Initialized ${OHMS_LAW_SPEC.labName} (LabSpec v1)`,
      baseVersion: 0,
      resultingVersion: 1,
      status: 'accepted'
    }
  ]);

  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [simRunning, setSimRunning] = useState(true);
  const [showDiscoveryBanner, setShowDiscoveryBanner] = useState(true);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(
    null
  );

  const [currentView, setCurrentView] = useState<AppView>('lab');
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);
  const [sessionStartTime, setSessionStartTime] = useState<number>(Date.now());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('Simulation');

  const [observations, setObservations] = useState<Record<string, number | string>[]>([]);
  const [testResults, setTestResults] = useState<VerificationTestResult[] | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [, setAuthTick] = useState(0);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusInfo | null>(null);
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null);
  const [firebaseConnected, setFirebaseConnected] = useState<boolean | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigRecord>(DEFAULT_PLATFORM_CONFIG);
  const [siteConfig, setSiteConfig] = useState<SiteControlConfig>(DEFAULT_SITE_CONFIG);
  const [trialStatus, setTrialStatus] = useState<UserTrialStatus | null>(null);
  const [serverAiUsedToday, setServerAiUsedToday] = useState(0);
  const [otpSessionVerified, setOtpSessionVerified] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [authModalAdminHint, setAuthModalAdminHint] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<LabLanguageCode>(() => {
    const saved = localStorage.getItem('ailab-lang-v1');
    return (LAB_LANGUAGES.some(l => l.code === saved) ? saved : 'en') as LabLanguageCode;
  });
  const [translatedCache, setTranslatedCache] = useState<
    Record<
      string,
      {
        labName: string;
        subtitle: string;
        aim: string;
        theory: string;
        procedure: string;
        result: string;
        vivaQuestions: string[];
      }
    >
  >({});
  const [translatingLang, setTranslatingLang] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const reportContainerRef = useRef<HTMLDivElement>(null);

  const openAuthModal = (mode: 'login' | 'register' = 'login', adminHint = false) => {
    setAuthModalMode(mode);
    setAuthModalAdminHint(adminHint);
    setIsAuthModalOpen(true);
  };

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const workspaceMainRef = useRef<HTMLElement>(null);
  const currentRecordIdRef = useRef<string | null>(null);
  const lastOwnerUidRef = useRef<string | null>(null);

  useEffect(() => {
    currentRecordIdRef.current = currentRecordId;
  }, [currentRecordId]);

  useEffect(() => {
    const nextUid = user?.uid || null;
    if (lastOwnerUidRef.current !== nextUid) {
      lastOwnerUidRef.current = nextUid;
      currentRecordIdRef.current = null;
      setCurrentRecordId(null);
    }
  }, [user?.uid]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('ailab-theme-v2', theme);
  }, [theme]);

  const recheckConnectivity = useCallback(async () => {
    const [statusData, healthOk, cfg, fbOk, siteCfg] = await Promise.all([
      fetch('/api/system-status')
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/health')
        .then(res => res.ok)
        .catch(() => false),
      loadPlatformConfig().catch(() => DEFAULT_PLATFORM_CONFIG),
      testConnection().catch(() => false),
      fetch('/api/site-config')
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null)
    ]);
    if (statusData) setSystemStatus(statusData);
    if (siteCfg) {
      setSiteConfig(siteCfg);
      const allowed = siteCfg.enabledLanguages || LAB_LANGUAGES.map(l => l.code);
      const fallbackLang = (siteCfg.defaultLanguage || 'en') as LabLanguageCode;
      if (siteCfg.allowUserLanguageSelection === false || !allowed.includes(selectedLanguage)) {
        setSelectedLanguage(fallbackLang);
      }
    }
    setBackendConnected(Boolean(statusData || healthOk));
    setPlatformConfig(cfg);
    setFirebaseConnected(fbOk);
  }, []);

  useEffect(() => {
    recheckConnectivity();
  }, [recheckConnectivity]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setTrialStatus(null);
      setServerAiUsedToday(0);
      setOtpSessionVerified(false);
      return;
    }
    user
      .getIdToken()
      .then(token =>
        Promise.all([
          fetch('/api/trial/status', {
            headers: { Authorization: `Bearer ${token}` }
          }).then(res => (res.ok ? res.json() : null)),
          fetch('/api/usage/status', {
            headers: { Authorization: `Bearer ${token}` }
          }).then(res => (res.ok ? res.json() : null)),
          fetch('/api/auth/otp-status', {
            headers: { Authorization: `Bearer ${token}` }
          }).then(res => (res.ok ? res.json() : null))
        ])
      )
      .then(([trialData, usageData, otpData]) => {
        if (!active) return;
        if (trialData) setTrialStatus(trialData);
        if (usageData && typeof usageData.usedToday === 'number') {
          setServerAiUsedToday(usageData.usedToday);
        }
        if (otpData && typeof otpData.otpVerified === 'boolean') {
          setOtpSessionVerified(otpData.otpVerified);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async nextUser => {
      setUser(nextUser);
      let loadedProfile: UserProfileRecord | null = null;
      if (nextUser && nextUser.emailVerified) {
        try {
          loadedProfile = await ensureUserProfile(nextUser);
          setProfile(loadedProfile);
        } catch {
          // ErrorBoundary / Firestore store handles permission issues cleanly
        }
      } else {
        setProfile(null);
      }
      if (!nextUser) {
        setOtpSessionVerified(false);
      }
      if (!isVerifiedAdminUser(nextUser, loadedProfile)) {
        setCurrentView(prev => (prev === 'admin' ? 'lab' : prev));
      }
    });
    return () => unsubscribe();
  }, []);

  const refreshUserVerification = useCallback(async () => {
    await auth.currentUser?.reload();
    const refreshed = auth.currentUser;
    if (refreshed) {
      setUser(refreshed);
      setAuthTick(t => t + 1);
      if (refreshed.emailVerified) {
        const p = await ensureUserProfile(refreshed);
        setProfile(p);
        try {
          const token = await refreshed.getIdToken();
          await fetch('/api/notify-signin', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` }
          });
        } catch {
          // non-blocking
        }
      }
    }
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToastMessage({ text, tone });
    setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const persistParticularLabHistory = useCallback(
    async (
      specToSave: LabSpec,
      nextAuditLog: AuditRecord[],
      options?: { createNewId?: boolean; startTime?: number }
    ) => {
      const id =
        options?.createNewId || !currentRecordIdRef.current
          ? crypto.randomUUID()
          : currentRecordIdRef.current;
      const createdBase = options?.startTime ?? sessionStartTime;
      if (options?.createNewId || !currentRecordIdRef.current) {
        currentRecordIdRef.current = id;
        setCurrentRecordId(id);
      }
      if (options?.startTime) {
        setSessionStartTime(options.startTime);
      }

      const duration = Math.max(0, Math.floor((Date.now() - createdBase) / 1000));
      const recordToSave: PracticalRecord = {
        id,
        title: specToSave.labName,
        subject: specToSave.domain,
        dateCreated: createdBase,
        lastModified: Date.now(),
        status: 'In Progress',
        duration,
        notes: '',
        spec: specToSave,
        auditLog: nextAuditLog.slice(0, 80),
        ownerId: user?.uid || 'guest',
        ...(user?.email ? { ownerEmail: user.email } : {})
      };

      await savePractical(recordToSave, user?.uid).catch(() => {});
      if (user && user.emailVerified) {
        savePracticalRecordCloud(user, recordToSave).catch(() => {});
      }
    },
    [sessionStartTime, user]
  );

  const commitSpecChange = useCallback(
    (nextSpec: LabSpec, audit: AuditRecord, clearHistory = false) => {
      const harmonized = enforceLabQualityHarness(nextSpec).spec;
      if (clearHistory) {
        setPastSpecs([]);
        setFutureSpecs([]);
        setObservations([]);
      } else {
        setPastSpecs(prev => [...prev.slice(-24), labSpec]);
        setFutureSpecs([]);
      }
      const nextAuditLog = clearHistory ? [audit] : [audit, ...auditLog].slice(0, 60);
      setLabSpec(harmonized);
      setAuditLog(nextAuditLog);
      persistParticularLabHistory(harmonized, nextAuditLog, {
        createNewId: clearHistory,
        startTime: clearHistory ? Date.now() : undefined
      });
    },
    [labSpec, auditLog, persistParticularLabHistory]
  );

  const applyLocalPatch = useCallback(
    (patchBody: Omit<PatchOperation, 'operationId' | 'baseVersion'>) => {
      const patch: PatchOperation = {
        ...patchBody,
        operationId: `op_${Date.now().toString(36)}`,
        baseVersion: labSpec.version
      };
      const validation = validatePatch(patch, labSpec);
      if (!validation.valid) {
        const rejected: AuditRecord = {
          operationId: patch.operationId,
          timestamp: Date.now(),
          operation: patch.operation,
          targetId: patch.targetId,
          summary: `Rejected ${patch.operation}`,
          baseVersion: labSpec.version,
          resultingVersion: labSpec.version,
          status: 'rejected',
          reason: validation.errors.join(' ')
        };
        setAuditLog(prev => [rejected, ...prev]);
        showToast(validation.errors[0] || 'Validation failed', 'error');
        return;
      }

      const outcome = applyValidatedPatch(labSpec, validation.normalizedPatch);
      const accepted: AuditRecord = {
        operationId: patch.operationId,
        timestamp: Date.now(),
        operation: patch.operation,
        targetId: patch.targetId,
        summary: outcome.summary,
        oldValue: outcome.oldValue,
        newValue: outcome.newValue,
        baseVersion: labSpec.version,
        resultingVersion: outcome.spec.version,
        status: 'accepted'
      };
      commitSpecChange(outcome.spec, accepted, false);
    },
    [labSpec, commitSpecChange, showToast]
  );

  const handleUndo = () => {
    if (pastSpecs.length === 0) return;
    const prevSpec = pastSpecs[pastSpecs.length - 1];
    setPastSpecs(p => p.slice(0, -1));
    setFutureSpecs(f => [labSpec, ...f]);
    setLabSpec(prevSpec);
    setAuditLog(prev => [
      {
        operationId: `undo_${Date.now().toString(36)}`,
        timestamp: Date.now(),
        operation: 'UNDO',
        summary: `Reverted to LabSpec v${prevSpec.version}`,
        baseVersion: labSpec.version,
        resultingVersion: prevSpec.version,
        status: 'accepted'
      },
      ...prev
    ]);
    showToast(`Reverted to v${prevSpec.version}`);
  };

  const handleRedo = () => {
    if (futureSpecs.length === 0) return;
    const nextSpec = futureSpecs[0];
    setFutureSpecs(f => f.slice(1));
    setPastSpecs(p => [...p, labSpec]);
    setLabSpec(nextSpec);
    setAuditLog(prev => [
      {
        operationId: `redo_${Date.now().toString(36)}`,
        timestamp: Date.now(),
        operation: 'REDO',
        summary: `Restored LabSpec v${nextSpec.version}`,
        baseVersion: labSpec.version,
        resultingVersion: nextSpec.version,
        status: 'accepted'
      },
      ...prev
    ]);
    showToast(`Restored v${nextSpec.version}`);
  };

  const loadPresetSpec = (preset: LabSpec) => {
    const fresh: LabSpec = JSON.parse(JSON.stringify(preset));
    setSelectedComponentId(null);
    setConnectFromId(null);
    setCurrentRecordId(null);
    setSessionStartTime(Date.now());
    setCurrentView('lab');
    setActiveTab('Simulation');
    setIsPresetModalOpen(false);
    commitSpecChange(
      fresh,
      {
        operationId: `preset_${Date.now().toString(36)}`,
        timestamp: Date.now(),
        operation: 'CREATE_LAB',
        summary: `Loaded preset "${fresh.labName}" (LabSpec v1)`,
        baseVersion: 0,
        resultingVersion: 1,
        status: 'accepted'
      },
      true
    );
    showToast(`Loaded: ${fresh.labName}`);
  };

  const isProActive = isUserProActive(profile) || Boolean(trialStatus?.active);
  const effectiveDailyLimit =
    typeof profile?.dailyAiLimitOverride === 'number' && profile.dailyAiLimitOverride >= 0
      ? profile.dailyAiLimitOverride
      : isUserProActive(profile)
        ? platformConfig.proDailyAiLimit
        : trialStatus?.active
          ? trialStatus.dailyAiLimit
          : platformConfig.freeDailyAiLimit;

  const usedAiToday = Math.max(profile?.aiRequestsToday || 0, serverAiUsedToday);

  const generateNewLab = async () => {
    if (!prompt.trim() || generating) return;

    if (!user) {
      showToast('Sign in or create a free account to generate AI labs.', 'error');
      openAuthModal('register', false);
      return;
    }

    const isAdmin = isVerifiedAdminUser(user, profile);
    if (!isAdmin) {
      if (platformConfig.maintenanceMode) {
        showToast('AI Lab Builder is currently in maintenance mode.', 'error');
        return;
      }
      if (!isProActive && !platformConfig.allowFreeAiCreate) {
        showToast('AI experiment creation is currently paused by the administrator.', 'error');
        setCurrentView('pricing');
        return;
      }
      if (usedAiToday >= effectiveDailyLimit) {
        showToast(`Your free daily AI limit (${effectiveDailyLimit}) has been reached. Try again tomorrow.`, 'error');
        if (!isProActive) setCurrentView('pricing');
        return;
      }
    }

    setGenerating(true);
    try {
      const token = user ? await user.getIdToken().catch(() => null) : null;
      const res = await fetch('/api/lab-command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message: prompt.trim(),
          modeHint: 'create',
          preferredModel: platformConfig.createLabModel,
          preferredLanguage: selectedLanguage
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not build experiment right now', 'error');
        return;
      }
      if (data.labSpec) {
        setPrompt('');
        setSelectedComponentId(null);
        setConnectFromId(null);
        setCurrentView('lab');
        setActiveTab('Simulation');
        commitSpecChange(data.labSpec, data.auditRecord, true);
        setServerAiUsedToday(c => c + 1);

        if (user && user.emailVerified) {
          incrementUserAiUsage(user, profile)
            .then(updated => {
              if (updated) setProfile(updated);
            })
            .catch(() => {});
        }
        showToast(`Created: ${data.labSpec.labName}`);
      }
    } catch {
      showToast('Network error contacting lab engine', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const saveCurrentPractical = useCallback(
    async (isManual = false) => {
      await persistParticularLabHistory(labSpec, auditLog);
      if (isManual) {
        showToast(user && user.emailVerified ? 'Saved locally & synced to Cloud' : 'Saved to Archive');
      }
    },
    [labSpec, auditLog, persistParticularLabHistory, showToast, user]
  );

  const handleOpenPractical = (record: PracticalRecord) => {
    setLabSpec(record.spec);
    setPastSpecs([]);
    setFutureSpecs([]);
    setAuditLog(record.auditLog || []);
    setObservations([]);
    setSelectedComponentId(null);
    currentRecordIdRef.current = record.id;
    setCurrentRecordId(record.id);
    setSessionStartTime(Date.now() - record.duration * 1000);
    setCurrentView('lab');
    setActiveTab('Simulation');
    showToast(`Opened: ${record.title}`);
  };

  const recordReading = () => {
    const row: Record<string, number | string> = {
      version: `v${labSpec.version}`
    };
    labSpec.controls.forEach(c => {
      const comp = labSpec.components.find(item => item.id === c.componentId);
      const val = comp?.properties?.[c.property];
      if (typeof val === 'number') row[c.label] = val;
    });
    labSpec.outputs.forEach(o => {
      row[`${o.label} (${o.unit})`] = o.value;
    });
    setObservations(prev => [...prev, row]);
    showToast('Observation recorded');
  };

  const observationHeaders =
    observations.length > 0
      ? Object.keys(observations[0])
      : [
          'version',
          ...labSpec.controls.map(c => c.label),
          ...labSpec.outputs.map(o => `${o.label} (${o.unit})`)
        ];

  const exportCSV = () => {
    setIsExportMenuOpen(false);
    const rows = observations.map(r => observationHeaders.map(h => r[h] ?? '').join(','));
    const csv = [observationHeaders.join(','), ...rows].join('\n');
    downloadFile(`${labSpec.labName.replace(/\s+/g, '_')}_Observations.csv`, csv, 'text/csv');
    showToast('CSV observations exported');
  };

  const exportExcelTSV = () => {
    setIsExportMenuOpen(false);
    const rows = observations.map(r => observationHeaders.map(h => r[h] ?? '').join('\t'));
    const tsv = [observationHeaders.join('\t'), ...rows].join('\n');
    downloadFile(
      `${labSpec.labName.replace(/\s+/g, '_')}_Observations.xls`,
      tsv,
      'application/vnd.ms-excel'
    );
    showToast('Excel sheet exported');
  };

  const exportLabSpecJSON = () => {
    setIsExportMenuOpen(false);
    downloadFile(
      `${labSpec.labName.replace(/\s+/g, '_')}_LabSpec_v${labSpec.version}.json`,
      JSON.stringify({ labSpec, observations, auditLog }, null, 2),
      'application/json'
    );
    showToast('LabSpec JSON exported');
  };

  const activeLangOption = getLanguageOption(selectedLanguage);
  const reportLabels = REPORT_LABELS_BY_LANG[activeLangOption.code] || REPORT_LABELS_BY_LANG.en;
  const translationKey = `${labSpec.labId}:${labSpec.version}:${activeLangOption.code}`;
  const translatedFields = translatedCache[translationKey];
  const displaySpec: LabSpec = translatedFields
    ? {
        ...labSpec,
        labName: translatedFields.labName || labSpec.labName,
        subtitle: translatedFields.subtitle || labSpec.subtitle,
        aim: translatedFields.aim || labSpec.aim,
        theory: translatedFields.theory || labSpec.theory,
        procedure: translatedFields.procedure || labSpec.procedure,
        result: translatedFields.result || labSpec.result,
        vivaQuestions:
          Array.isArray(translatedFields.vivaQuestions) && translatedFields.vivaQuestions.length > 0
            ? translatedFields.vivaQuestions
            : labSpec.vivaQuestions
      }
    : labSpec;

  const translateActiveLab = useCallback(
    async (targetCode: LabLanguageCode) => {
      if (targetCode === 'en') return;
      const cacheKey = `${labSpec.labId}:${labSpec.version}:${targetCode}`;
      if (translatedCache[cacheKey]) return;

      setTranslatingLang(true);
      try {
        const token = user ? await user.getIdToken().catch(() => null) : null;
        const res = await fetch('/api/lab-translate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            labSpec,
            targetLanguage: targetCode
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.translated) {
          showToast(
            data.error || `Showing localized report headings in ${getLanguageOption(targetCode).name}`,
            'error'
          );
          return;
        }
        setTranslatedCache(prev => ({ ...prev, [cacheKey]: data.translated }));
        showToast(`Lab explanation translated to ${getLanguageOption(targetCode).nativeName}`);
      } catch {
        showToast('Could not translate explanation text right now.', 'error');
      } finally {
        setTranslatingLang(false);
      }
    },
    [labSpec, translatedCache, user, showToast]
  );

  const handleSelectLanguage = (nextCode: LabLanguageCode) => {
    setSelectedLanguage(nextCode);
    localStorage.setItem('ailab-lang-v1', nextCode);
    if (nextCode !== 'en') {
      translateActiveLab(nextCode);
    } else {
      showToast('Language set to English');
    }
  };

  const buildLocalizedReportHtml = () => {
    const dir = activeLangOption.rtl ? 'rtl' : 'ltr';
    const esc = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const obsRows = observations
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td>${observationHeaders.map(h => `<td>${esc(String(r[h] ?? '--'))}</td>`).join('')}</tr>`
      )
      .join('');
    return `<!doctype html>
<html lang="${activeLangOption.code}" dir="${dir}">
<head>
<meta charset="UTF-8" />
<title>${esc(displaySpec.labName)} — ${esc(reportLabels.reportTitle)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.6; }
  h1 { color: #1e3a8a; margin-bottom: 4px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 24px; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; }
  h2 { color: #2563eb; font-size: 16px; margin-top: 22px; margin-bottom: 6px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; white-space: pre-wrap; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
  th { background: #eff6ff; color: #1e3a8a; }
</style>
</head>
<body>
  <h1>${esc(displaySpec.labName)}</h1>
  <div class="meta">${esc(reportLabels.reportTitle)} · ${esc(reportLabels.domain)}: ${esc(displaySpec.domain.toUpperCase())} · ${esc(reportLabels.language)}: ${esc(activeLangOption.name)} (${esc(activeLangOption.nativeName)}) · v${displaySpec.version}</div>
  <h2>${esc(reportLabels.aim)}</h2><p>${esc(displaySpec.aim)}</p>
  <h2>${esc(reportLabels.theory)}</h2><p>${esc(displaySpec.theory)}</p>
  <h2>${esc(reportLabels.procedure)}</h2><div class="box">${esc(displaySpec.procedure)}</div>
  <h2>${esc(reportLabels.outputs)}</h2>
  <ul>${displaySpec.outputs.map(o => `<li><strong>${esc(o.label)}:</strong> ${o.value} ${esc(o.unit)}</li>`).join('')}</ul>
  ${
    observations.length > 0
      ? `<h2>${esc(reportLabels.observations)}</h2><table><thead><tr><th>#</th>${observationHeaders.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${obsRows}</tbody></table>`
      : ''
  }
  <h2>${esc(reportLabels.result)}</h2><p>${esc(displaySpec.result)}</p>
  <h2>${esc(reportLabels.viva)}</h2>
  <ol>${displaySpec.vivaQuestions.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
</body>
</html>`;
  };

  const exportHTMLReport = () => {
    setIsExportMenuOpen(false);
    downloadFile(
      `${displaySpec.labName.replace(/\s+/g, '_')}_Report_${activeLangOption.code}.html`,
      buildLocalizedReportHtml(),
      'text/html;charset=utf-8'
    );
    showToast(`Experiment Report (${activeLangOption.nativeName}) exported`);
  };

  const exportPDF = async () => {
    setIsExportMenuOpen(false);
    if (activeLangOption.code !== 'en' && reportContainerRef.current) {
      try {
        const canvas = await html2canvas(reportContainerRef.current, {
          scale: 2,
          backgroundColor: '#ffffff'
        });
        const imgData = canvas.toDataURL('image/png');
        const doc = new jsPDF('p', 'mm', 'a4');
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        const imgW = pageW - 20;
        const imgH = (canvas.height * imgW) / canvas.width;
        let heightLeft = imgH;
        let pos = 10;
        doc.addImage(imgData, 'PNG', 10, pos, imgW, imgH);
        heightLeft -= pageH - 20;
        while (heightLeft > 0) {
          pos = heightLeft - imgH + 10;
          doc.addPage();
          doc.addImage(imgData, 'PNG', 10, pos, imgW, imgH);
          heightLeft -= pageH - 20;
        }
        doc.save(`${displaySpec.labName.replace(/\s+/g, '_')}_Report_${activeLangOption.code}.pdf`);
        showToast(`PDF Report (${activeLangOption.nativeName}) exported`);
        return;
      } catch {
        // fallback cleanly to standard jsPDF text below
      }
    }

    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text(displaySpec.labName, 20, 22);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(
      `${reportLabels.domain}: ${displaySpec.domain.toUpperCase()}  |  ${reportLabels.language}: ${activeLangOption.name}  |  LabSpec v${displaySpec.version}`,
      20,
      30
    );
    doc.setTextColor(0);

    let y = 42;
    const addBlock = (title: string, text?: string) => {
      if (!text) return;
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(title, 20, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      const lines = doc.splitTextToSize(text, 170);
      doc.text(lines, 20, y);
      y += lines.length * 5.5 + 8;
    };

    addBlock(reportLabels.aim, displaySpec.aim);
    addBlock(reportLabels.theory, displaySpec.theory);
    addBlock(reportLabels.procedure, displaySpec.procedure);
    addBlock(
      reportLabels.outputs,
      displaySpec.outputs.map(o => `${o.label}: ${o.value} ${o.unit}`).join('\n')
    );
    addBlock(reportLabels.result, displaySpec.result);

    doc.save(`${displaySpec.labName.replace(/\s+/g, '_')}_Report_${activeLangOption.code}.pdf`);
    showToast(`PDF lab report (${activeLangOption.name}) exported`);
  };

  const exportZIP = async () => {
    setIsExportMenuOpen(false);
    const zip = new JSZip();
    zip.file('labspec.json', JSON.stringify(displaySpec, null, 2));
    zip.file(`experiment_report_${activeLangOption.code}.html`, buildLocalizedReportHtml());
    zip.file('audit_log.json', JSON.stringify(auditLog, null, 2));
    if (observations.length > 0) {
      const rows = observations.map(r => observationHeaders.map(h => r[h] ?? '').join(','));
      zip.file('observations.csv', [observationHeaders.join(','), ...rows].join('\n'));
    }
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${displaySpec.labName.replace(/\s+/g, '_')}_Bundle.zip`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ZIP bundle exported');
  };

  const downloadFile = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const characteristicSeries = generateCharacteristicSeries(labSpec);
  const allowedAddTypes = APPROVED_MODELS[labSpec.simulation.modelId]?.allowedComponents || [];
  const chartGridColor = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const chartTickColor = theme === 'dark' ? '#94A3B8' : '#64748B';

  const outputValueColors = [
    'text-[#2563EB] dark:text-sky-400',
    'text-[#CA8A04] dark:text-yellow-400',
    'text-[#EF4444] dark:text-rose-400'
  ];

  return (
    <div className="flex flex-col min-h-screen lg:h-screen bg-slate-50/70 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-sans overflow-x-hidden lg:overflow-hidden">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 lg:static h-16 bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8 shrink-0 z-30">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setCurrentView('lab')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl group"
        >
          <WebsiteLogoMark className="w-9 h-9 rounded-xl shadow-[0_2px_8px_rgba(37,99,235,0.28)] group-hover:scale-105 transition-transform" />
          <div className="flex flex-col leading-none">
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              {siteConfig.siteName}
            </span>
            <span className="hidden sm:inline-block text-[9px] font-mono font-bold tracking-[0.18em] text-[#2563EB] dark:text-sky-400 uppercase mt-0.5">
              Synapse STEM Lab
            </span>
          </div>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setCurrentView('lab')}
            className={cn(
              'py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2',
              currentView === 'lab'
                ? 'text-[#2563EB] dark:text-sky-400 border-[#2563EB]'
                : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
            )}
          >
            Workspace
          </button>
          <button
            type="button"
            onClick={() => setIsPresetModalOpen(true)}
            className="py-1.5 whitespace-nowrap shrink-0 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors border-b-2 border-transparent"
          >
            Experiments
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('history')}
            className={cn(
              'py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2',
              currentView === 'history'
                ? 'text-[#2563EB] dark:text-sky-400 border-[#2563EB]'
                : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
            )}
          >
            Archive
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('pricing')}
            className={cn(
              'py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2',
              currentView === 'pricing'
                ? 'text-[#2563EB] dark:text-sky-400 border-[#2563EB]'
                : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
            )}
          >
            Free access
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('settings')}
            className={cn(
              'py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2',
              currentView === 'settings'
                ? 'text-[#2563EB] dark:text-sky-400 border-[#2563EB]'
                : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
            )}
          >
            Settings
          </button>
          {(siteConfig.showAdminButton || isVerifiedAdminUser(user, profile)) && (
            <button
              type="button"
              onClick={() => {
                if (isVerifiedAdminUser(user, profile) && otpSessionVerified) {
                  setCurrentView('admin');
                } else {
                  openAuthModal('login', true);
                }
              }}
              className={cn(
                'py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 inline-flex items-center gap-1',
                currentView === 'admin'
                  ? 'text-[#EF4444] border-[#EF4444]'
                  : 'text-[#EF4444]/85 border-transparent hover:text-[#EF4444]'
              )}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Auth Status + Primary Action (+ Mobile Menu Toggle) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => {
                if (user.emailVerified) {
                  setCurrentView('settings');
                } else {
                  openAuthModal('login', false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 min-h-[40px] transition-colors"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#2563EB]" />
              <span className="max-w-[78px] sm:max-w-[110px] truncate">
                {profile?.displayName || user.displayName || user.email?.split('@')[0]}
              </span>
              {isUserProActive(profile) ? (
                <span className="text-[10px] font-mono font-bold text-[#CA8A04]">PRO</span>
              ) : trialStatus?.active ? (
                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">TRIAL</span>
              ) : null}
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openAuthModal('login', false)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 min-h-[40px] transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register', false)}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] active:translate-y-[1px] active:shadow-none text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition-all"
              >
                <span>Sign Up</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (currentView !== 'lab') setCurrentView('lab');
              setIsChatOpen(v => !v);
            }}
            className={cn(
              'hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 min-h-[40px] active:translate-y-[2px] active:shadow-none',
              isChatOpen && currentView === 'lab'
                ? 'bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_3px_0_0_#CA8A04]'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF]'
            )}
          >
            <MessageSquare className="w-4 h-4" />
            Lab Assistant
          </button>

          <button
            type="button"
            onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="sm:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-yellow-400" /> : <Moon className="w-4 h-4 text-[#2563EB]" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentView !== 'lab') setCurrentView('lab');
              setIsChatOpen(v => !v);
            }}
            aria-label="Toggle Lab Assistant"
            className={cn(
              'sm:hidden p-2 rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center transition-all',
              isChatOpen && currentView === 'lab'
                ? 'bg-[#FACC15] text-slate-900 border border-[#CA8A04]'
                : 'bg-[#2563EB] text-white border border-[#1E40AF]'
            )}
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsMobileNavOpen(v => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {isMobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      {isMobileNavOpen && (
        <div className="lg:hidden bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col gap-1 z-20 animate-fade-up shadow-lg">
          <button
            type="button"
            onClick={() => {
              setCurrentView('lab');
              setIsMobileNavOpen(false);
            }}
            className={cn(
              'text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors',
              currentView === 'lab'
                ? 'bg-blue-50 dark:bg-sky-950/60 text-[#2563EB] dark:text-sky-400'
                : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            )}
          >
            Workspace
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPresetModalOpen(true);
              setIsMobileNavOpen(false);
            }}
            className="text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Experiments (9 Labs)
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentView('history');
              setIsMobileNavOpen(false);
            }}
            className="text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Archive
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentView('pricing');
              setIsMobileNavOpen(false);
            }}
            className="text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Free access
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentView('settings');
              setIsMobileNavOpen(false);
            }}
            className="text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2"
          >
            <Settings className="w-4 h-4 text-[#2563EB]" />
            Settings &amp; Open Source
          </button>
          {(siteConfig.showAdminButton || isVerifiedAdminUser(user, profile)) && (
            <button
              type="button"
              onClick={() => {
                setIsMobileNavOpen(false);
                if (isVerifiedAdminUser(user, profile) && otpSessionVerified) {
                  setCurrentView('admin');
                } else {
                  openAuthModal('login', true);
                }
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#EF4444] flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {isVerifiedAdminUser(user, profile) && otpSessionVerified
                ? 'Admin Console'
                : isVerifiedAdminUser(user, profile)
                  ? 'Admin OTP Verify'
                  : 'Admin Sign In'}
            </button>
          )}
          {user && user.emailVerified ? (
            <button
              type="button"
              onClick={() => {
                setIsMobileNavOpen(false);
                setCurrentView('settings');
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-bold text-slate-900 dark:text-white"
            >
              Account ({user.email})
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2 px-1 py-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  openAuthModal('login', false);
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-center text-sm font-bold text-slate-900 dark:text-white"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  openAuthModal('register', false);
                }}
                className="px-3 py-2.5 rounded-xl bg-[#FACC15] border border-[#CA8A04] text-center text-sm font-bold text-slate-900"
              >
                Sign Up
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setCurrentView('lab');
              setIsChatOpen(true);
              setIsMobileNavOpen(false);
            }}
            className="text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#2563EB] dark:text-sky-400"
          >
            Open Lab Assistant
          </button>
        </div>
      )}

      {/* Admin Broadcast Banner */}
      {platformConfig.announcementText && (
        <div className="bg-[#FEF9C3] dark:bg-yellow-950/50 border-b border-[#FDE047] dark:border-yellow-800 px-4 sm:px-6 py-2 text-xs font-semibold text-slate-900 dark:text-yellow-100 flex items-center justify-center gap-2 shrink-0">
          <Megaphone className="w-3.5 h-3.5 text-[#CA8A04] shrink-0" />
          <span className="truncate">{platformConfig.announcementText}</span>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {platformConfig.maintenanceMode &&
        !isVerifiedAdminUser(user, profile) &&
        currentView !== 'settings' ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-white dark:bg-[#0B1120]">
            <div className="max-w-md bg-white dark:bg-[#111827] border-2 border-[#FACC15] rounded-2xl p-6 text-center space-y-3">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Scheduled Maintenance
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                AI Lab Builder is undergoing quick updates. Please check back shortly or sign in as Administrator in Settings.
              </p>
              <button
                type="button"
                onClick={() => (user ? setCurrentView('settings') : setIsAuthModalOpen(true))}
                className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold"
              >
                {user ? 'Open Settings' : 'Admin Sign In'}
              </button>
            </div>
          </div>
        ) : currentView === 'history' ? (
          <PracticalHistory user={user} onOpen={handleOpenPractical} onNotify={t => showToast(t)} />
        ) : currentView === 'pricing' ? (
          <PricingView
            user={user}
            siteConfig={siteConfig}
            dailyAiLimit={effectiveDailyLimit}
            onRequireAuth={() => {
              setAuthModalAdminHint(false);
              setIsAuthModalOpen(true);
            }}
          />
        ) : currentView === 'settings' ? (
          <SettingsOpenSourceView
            user={user}
            profile={profile}
            systemStatus={systemStatus}
            backendConnected={backendConnected}
            firebaseConnected={firebaseConnected}
            effectiveDailyLimit={effectiveDailyLimit}
            onOpenAuth={() => {
              setAuthModalAdminHint(false);
              setIsAuthModalOpen(true);
            }}
            onRefreshVerification={refreshUserVerification}
            onRecheckConnectivity={recheckConnectivity}
            onOpenPricing={() => setCurrentView('pricing')}
            onDownloadLabSpecSample={exportLabSpecJSON}
            onNotify={showToast}
          />
        ) : currentView === 'admin' && user && isVerifiedAdminUser(user, profile) && otpSessionVerified ? (
          <AdminDashboardView
            currentUser={user}
            systemStatus={systemStatus}
            siteConfig={siteConfig}
            onConfigUpdated={next => setPlatformConfig(next)}
            onSiteConfigUpdated={next => setSiteConfig(next)}
            onOpenPractical={handleOpenPractical}
            onNotify={showToast}
          />
        ) : (
          <main ref={workspaceMainRef} className="flex-1 flex flex-col min-w-0 overflow-y-auto custom-scrollbar">
            {/* Clean White Hero & Experiment Picture Gallery */}
            {showDiscoveryBanner && activeTab === 'Simulation' && (
              <section className="lab-hero-surface bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-5 sm:py-7 shrink-0 animate-fade-up">
                <div className="max-w-7xl mx-auto space-y-5">
                  <div className="grid md:grid-cols-12 gap-5 lg:gap-8 items-center">
                    {/* Left: Crisp Human Editorial Headline + Lab Creator */}
                    <div className="md:col-span-7 lg:col-span-7 flex flex-col justify-center space-y-3.5">
                      <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-blue-50/90 dark:bg-sky-950/60 border border-blue-200/80 dark:border-sky-800/70 text-[11px] font-semibold text-[#2563EB] dark:text-sky-300">
                        <Sparkles className="w-3.5 h-3.5 text-[#CA8A04] dark:text-yellow-400" />
                        Interactive Real-Time STEM Studio
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-extrabold text-slate-900 dark:text-white tracking-tight text-balance leading-tight">
                        {siteConfig.heroTitle}
                      </h1>

                      <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                        {siteConfig.heroSubtitle}
                      </p>

                      <form
                        onSubmit={e => {
                          e.preventDefault();
                          generateNewLab();
                        }}
                        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1"
                      >
                        <div className="flex-1 flex items-center bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-[#2563EB]/10 rounded-xl px-3.5 py-2 transition-all shadow-xs">
                          <Search className="w-4 h-4 text-[#2563EB] shrink-0 mr-2.5" />
                          <input
                            type="text"
                            value={prompt}
                            onChange={e => setPrompt(e.target.value)}
                            placeholder="Describe any experiment (e.g. Acid-base titration, optics prism, or rocket launch)..."
                            className="w-full bg-transparent border-none outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 py-1 min-w-0"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={!prompt.trim() || generating}
                          className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FDE047] to-[#FACC15] hover:from-[#FACC15] hover:to-[#EAB308] disabled:opacity-45 text-slate-900 border border-[#CA8A04] shadow-[0_3px_0_0_#CA8A04] active:translate-y-[2px] active:shadow-none text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-2 min-h-[44px]"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>{generating ? 'Building...' : 'Create Lab'}</span>
                        </button>
                      </form>
                    </div>

                    {/* Right: Custom Website Hero Brand Logo Emblem */}
                    <div className="md:col-span-5 lg:col-span-5 flex items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50/70 dark:from-slate-900 dark:via-[#0F172A] dark:to-sky-950/40 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-2 min-h-[170px] max-h-[220px] lab-card-elevated overflow-hidden">
                      <HeroBrandLogo siteName={siteConfig.siteName} />
                    </div>
                  </div>

                  {/* 5 Illustrated Experiment Picture Cards (horizontal swipe on mobile, crisp grid on tablet/desktop) */}
                  <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 gap-3 pb-1 sm:pb-0">
                    {HERO_PRESET_SPECS.map(preset => {
                      const isActive = labSpec.simulation.modelId === preset.simulation.modelId;
                      const meta = PRESET_SHORT_META[preset.simulation.modelId];
                      return (
                        <button
                          key={preset.labId}
                          type="button"
                          onClick={() => loadPresetSpec(preset)}
                          className={cn(
                            'group text-left rounded-2xl border-2 p-2.5 transition-all duration-200 flex flex-col gap-2 bg-white dark:bg-slate-900 hover:-translate-y-1 shrink-0 w-[154px] sm:w-auto snap-start',
                            isActive
                              ? 'border-[#2563EB] shadow-[0_4px_0_0_#2563EB] ring-2 ring-[#2563EB]/15'
                              : 'border-slate-200 dark:border-slate-800 hover:border-[#FACC15] shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:shadow-md'
                          )}
                        >
                          <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-white border border-slate-100 dark:border-slate-800 flex items-center justify-center">
                            <ExperimentCartoonPicture modelId={preset.simulation.modelId} />
                          </div>
                          <div className="px-1 flex items-center justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize">
                                {preset.domain}
                              </div>
                              <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#2563EB] truncate">
                                {meta?.shortTitle || preset.labName}
                              </div>
                            </div>
                            {isActive && (
                              <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Workspace Toolbar: Active Lab Info, Tabs, Tactile Controls */}
            <div className="bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-6 py-3.5 shrink-0 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 dark:bg-sky-950/60 border border-blue-200/70 dark:border-sky-800/60 capitalize font-semibold text-[#2563EB] dark:text-sky-400">
                      {labSpec.domain}
                    </span>
                    <span className="font-mono tabular-nums text-[11px]">
                      {labSpec.labId} · v{labSpec.version}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                      {user
                        ? `AI Quota: ${usedAiToday}/${effectiveDailyLimit} (${isUserProActive(profile) ? 'Pro 100' : trialStatus?.active ? 'Trial' : 'Free 10'})`
                        : 'Sign in for 10 Free AI Labs'}
                    </span>
                    {labSpec.subtitle && (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <span className="truncate hidden sm:inline">{labSpec.subtitle}</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate mt-1">
                    {displaySpec.labName}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Language Selector for Lab Explanations & Experiment Reports */}
                  {siteConfig.allowUserLanguageSelection !== false ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none min-h-[40px]">
                      {translatingLang ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] shrink-0" />
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      )}
                      <select
                        aria-label="Select lab explanation language"
                        value={selectedLanguage}
                        onChange={e => handleSelectLanguage(e.target.value as LabLanguageCode)}
                        className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer pr-1"
                      >
                        {LAB_LANGUAGES.filter(l =>
                          (siteConfig.enabledLanguages || LAB_LANGUAGES.map(x => x.code)).includes(
                            l.code
                          )
                        ).map(lang => (
                          <option
                            key={lang.code}
                            value={lang.code}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          >
                            {lang.name} ({lang.nativeName})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]">
                      <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
                      {activeLangOption.nativeName}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsReportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FEF9C3] dark:bg-yellow-950/40 border border-[#FACC15] dark:border-yellow-700 hover:bg-[#FEF08A] text-xs font-bold text-slate-900 dark:text-yellow-200 transition-all whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#CA8A04]" />
                    Report
                  </button>
                  {activeTab === 'Simulation' && (
                    <button
                      type="button"
                      onClick={() => setShowDiscoveryBanner(v => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      {showDiscoveryBanner ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showDiscoveryBanner ? 'Focus Stage' : 'Show Pictures'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-all min-h-[40px] min-w-[40px] flex items-center justify-center"
                  >
                    {theme === 'dark' ? <Sun className="w-4 h-4 text-yellow-400" /> : <Moon className="w-4 h-4 text-[#2563EB]" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={pastSpecs.length === 0}
                    title="Undo change"
                    aria-label="Undo change"
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none text-slate-700 dark:text-slate-200 disabled:opacity-35 hover:bg-slate-50 transition-all min-h-[40px] min-w-[40px] flex items-center justify-center"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={futureSpecs.length === 0}
                    title="Redo change"
                    aria-label="Redo change"
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none text-slate-700 dark:text-slate-200 disabled:opacity-35 hover:bg-slate-50 transition-all min-h-[40px] min-w-[40px] flex items-center justify-center"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPresetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:bg-slate-50 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#EF4444]" />
                    Presets
                  </button>

                  <button
                    type="button"
                    onClick={() => saveCurrentPractical(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:bg-slate-50 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Save className="w-3.5 h-3.5 text-[#2563EB]" />
                    Save
                  </button>

                  <div className="relative" ref={exportMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsExportMenuOpen(v => !v)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-xs font-bold transition-all whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {isExportMenuOpen && (
                      <div className="absolute right-0 mt-2 w-48 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl py-1.5 z-40 animate-fade-up">
                        <button
                          type="button"
                          onClick={exportCSV}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Table2 className="w-3.5 h-3.5 text-[#2563EB]" /> Observations CSV
                        </button>
                        <button
                          type="button"
                          onClick={exportExcelTSV}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Table2 className="w-3.5 h-3.5 text-[#EAB308]" /> Excel Sheet (.xls)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsExportMenuOpen(false);
                            setIsReportModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-[#2563EB] dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5" /> Experiment Report ({activeLangOption.nativeName})
                        </button>
                        <button
                          type="button"
                          onClick={exportPDF}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#EF4444]" /> PDF Report
                        </button>
                        <button
                          type="button"
                          onClick={exportHTMLReport}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Globe className="w-3.5 h-3.5 text-emerald-600" /> HTML Report ({activeLangOption.code.toUpperCase()})
                        </button>
                        <button
                          type="button"
                          onClick={exportLabSpecJSON}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#2563EB]" /> LabSpec JSON
                        </button>
                        <button
                          type="button"
                          onClick={exportZIP}
                          className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-500" /> Full ZIP Bundle
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Workspace Section Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                {WORKSPACE_TABS.map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all',
                      activeTab === tab
                        ? 'bg-[#2563EB] text-white shadow-[0_2px_0_0_#1E40AF]'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Tab Body */}
            <div className="flex-1 p-3.5 sm:p-6">
              {activeTab === 'Simulation' ? (
                <div className="flex flex-col gap-5 sm:gap-6 max-w-7xl mx-auto">
                  <div
                    className={cn(
                      'flex flex-wrap gap-4 sm:gap-5 items-stretch',
                      isChatOpen ? '2xl:flex-nowrap' : 'xl:flex-nowrap'
                    )}
                  >
                    {/* Left Column: Controls & Equipment */}
                    <section
                      className={cn(
                        'w-full md:w-[calc(50%-0.625rem)] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated flex flex-col shrink-0 order-2',
                        isChatOpen ? '2xl:w-[275px] 2xl:order-1' : 'xl:w-[285px] xl:order-1'
                      )}
                    >
                      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40 rounded-t-2xl">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          Controls &amp; Parts
                        </h3>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                          {labSpec.components.length} parts
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col gap-4 overflow-y-auto max-h-[380px] xl:max-h-[430px] custom-scrollbar">
                        {labSpec.controls.map(ctrl => {
                          const comp = labSpec.components.find(c => c.id === ctrl.componentId);
                          const val = Number(comp?.properties?.[ctrl.property] ?? ctrl.min);
                          return (
                            <div key={ctrl.id} className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor={ctrl.id}
                                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate"
                                >
                                  {ctrl.label}
                                </label>
                                <span className="text-xs font-mono tabular-nums font-bold text-[#2563EB] dark:text-sky-400 shrink-0 px-2 py-0.5 rounded-md bg-blue-50/80 dark:bg-sky-950/50">
                                  {val.toFixed(ctrl.step < 0.1 ? 2 : ctrl.step < 1 ? 1 : 0)}{' '}
                                  <span className="text-slate-400 font-normal">{ctrl.unit}</span>
                                </span>
                              </div>
                              <input
                                id={ctrl.id}
                                type="range"
                                className="w-full lab-slider cursor-pointer"
                                min={ctrl.min}
                                max={ctrl.max}
                                step={ctrl.step}
                                value={val}
                                onChange={e => {
                                  const nextVal = parseFloat(e.target.value);
                                  applyLocalPatch({
                                    operation: 'UPDATE_COMPONENT',
                                    targetId: ctrl.componentId,
                                    updates: { properties: { [ctrl.property]: nextVal } }
                                  });
                                }}
                              />
                            </div>
                          );
                        })}

                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Add Parts to Stage
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {allowedAddTypes.map(type => (
                              <button
                                key={type}
                                type="button"
                                onClick={() =>
                                  applyLocalPatch({
                                    operation: 'ADD_COMPONENT',
                                    updates: { component: { type: type as ComponentType } }
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#2563EB] text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none active:translate-y-[1px] transition-all"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#EF4444]" />
                                {METADATA_CATALOGUE[type].displayName}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSimRunning(r => !r)}
                          className={cn(
                            'flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all min-h-[42px] active:translate-y-[2px] active:shadow-none whitespace-nowrap',
                            simRunning
                              ? 'bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_3px_0_0_#CA8A04]'
                              : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF]'
                          )}
                        >
                          {simRunning ? (
                            <>
                              <Pause className="w-4 h-4" /> Pause
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4" /> Start
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const base = PRESET_SPECS.find(
                              p => p.simulation.modelId === labSpec.simulation.modelId
                            );
                            if (base) loadPresetSpec(base);
                          }}
                          className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#EF4444] hover:bg-[#DC2626] text-white border border-[#B91C1C] shadow-[0_3px_0_0_#B91C1C] active:translate-y-[2px] active:shadow-none transition-all min-h-[42px] whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset
                        </button>
                      </div>
                    </section>

                    {/* Center Column: Bright White Interactive Cartoon Stage */}
                    <section
                      className={cn(
                        'w-full min-w-0 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated overflow-hidden flex flex-col order-1 min-h-[280px] aspect-[16/11] sm:aspect-auto sm:h-[430px] lg:h-[490px]',
                        isChatOpen ? '2xl:flex-1 2xl:order-2 2xl:h-auto 2xl:min-h-[520px]' : 'xl:flex-1 xl:order-2 xl:h-auto xl:min-h-[520px]'
                      )}
                    >
                      <div className="min-h-11 py-1.5 bg-slate-50/70 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-4 flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2.5 text-xs font-mono min-w-0">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold whitespace-nowrap',
                              simRunning
                                ? 'bg-blue-50 dark:bg-sky-950/70 text-[#2563EB] dark:text-sky-400'
                                : 'bg-red-50 dark:bg-rose-950/60 text-[#EF4444]'
                            )}
                          >
                            {simRunning ? '▶ Simulation Active' : '⏸ Paused'}
                          </span>
                          {selectedComponentId && (
                            <span className="text-slate-600 dark:text-slate-300 hidden sm:inline truncate">
                              · Selected: {selectedComponentId}
                            </span>
                          )}
                        </div>

                        {(labSpec.simulation.modelId === 'ohms_law' ||
                          labSpec.simulation.modelId === 'rc_circuit') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (connectFromId) {
                                setConnectFromId(null);
                              } else if (selectedComponentId) {
                                setConnectFromId(selectedComponentId);
                                showToast('Now click the second part to connect wire');
                              } else {
                                showToast('Click a part first, then click Wire Parts', 'error');
                              }
                            }}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0',
                              connectFromId
                                ? 'bg-[#EF4444] text-white'
                                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#2563EB]'
                            )}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            {connectFromId ? 'Cancel Wire' : 'Wire Parts'}
                          </button>
                        )}
                      </div>

                      <div className="flex-1 min-h-0">
                        <LabStageRenderer
                          spec={labSpec}
                          simRunning={simRunning}
                          selectedComponentId={selectedComponentId}
                          onSelectComponent={setSelectedComponentId}
                          onMoveComponent={(id, pos: LabPosition) =>
                            applyLocalPatch({
                              operation: 'MOVE_COMPONENT',
                              targetId: id,
                              updates: { position: pos }
                            })
                          }
                          onToggleSwitch={(id, closed) =>
                            applyLocalPatch({
                              operation: 'UPDATE_COMPONENT',
                              targetId: id,
                              updates: { properties: { closed } }
                            })
                          }
                          connectFromId={connectFromId}
                          onConnectComponents={(from, to) => {
                            setConnectFromId(null);
                            applyLocalPatch({
                              operation: 'CONNECT',
                              updates: { connection: { from, to } }
                            });
                          }}
                          theme={theme}
                        />
                      </div>
                    </section>

                    {/* Right Column: Live Readings & Graph */}
                    <section
                      className={cn(
                        'w-full md:w-[calc(50%-0.625rem)] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated flex flex-col shrink-0 order-3',
                        isChatOpen ? '2xl:w-[305px]' : 'xl:w-[315px]'
                      )}
                    >
                      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40 rounded-t-2xl">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          Live Measurements
                        </h3>
                        <button
                          type="button"
                          onClick={recordReading}
                          className="px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] active:translate-y-[1px] active:shadow-none text-xs font-bold transition-all whitespace-nowrap shrink-0"
                        >
                          + Record
                        </button>
                      </div>

                      <div className="p-4 space-y-2.5">
                        {labSpec.outputs.map((out, idx) => (
                          <div
                            key={out.key}
                            className="flex items-center justify-between border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 hover:border-[#2563EB]/40 px-3.5 py-2.5 rounded-xl transition-colors"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {out.label}
                              </div>
                              {out.formulaText && (
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                  {out.formulaText}
                                </div>
                              )}
                            </div>
                            <span
                              className={cn(
                                'font-mono tabular-nums text-sm font-bold shrink-0',
                                outputValueColors[idx % outputValueColors.length]
                              )}
                            >
                              {out.value}{' '}
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {out.unit}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex-1 flex flex-col p-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-600 dark:text-slate-400 mb-2 font-mono font-semibold">
                          {labSpec.graph.yLabel} vs {labSpec.graph.xLabel}
                        </div>
                        <div className="h-[185px] w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
                          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <LineChart
                              data={characteristicSeries}
                              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                            >
                              <CartesianGrid
                                strokeDasharray="3 3"
                                stroke={chartGridColor}
                                vertical={false}
                              />
                              <XAxis
                                dataKey={labSpec.graph.xKey}
                                stroke={chartTickColor}
                                fontSize={10}
                                tickLine={false}
                                axisLine={false}
                              />
                              <YAxis
                                stroke={chartTickColor}
                                fontSize={10}
                                tickLine={false}
                                axisLine={false}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: theme === 'dark' ? '#111827' : '#FFFFFF',
                                  borderColor: chartGridColor,
                                  fontSize: '11px',
                                  borderRadius: '10px'
                                }}
                              />
                              <Line
                                type="monotone"
                                dataKey={labSpec.graph.yKey}
                                stroke="#2563EB"
                                strokeWidth={2.5}
                                dot={false}
                                isAnimationActive={false}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* Observation Ledger */}
                  <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated overflow-hidden">
                    <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/50 dark:bg-slate-900/40">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          Observation Table
                        </h3>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          · {observations.length} saved
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={exportCSV}
                          disabled={observations.length === 0}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={exportExcelTSV}
                          disabled={observations.length === 0}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-none hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => setObservations([])}
                          disabled={observations.length === 0}
                          className="p-2 rounded-xl text-slate-500 hover:text-[#EF4444] disabled:opacity-40"
                          aria-label="Clear observations"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={recordReading}
                          className="px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] active:translate-y-[1px] active:shadow-none text-xs font-bold whitespace-nowrap"
                        >
                          Record Reading
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[210px] custom-scrollbar">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-2.5 font-mono font-semibold">#</th>
                            {observationHeaders.map(h => (
                              <th key={h} className="px-4 py-2.5 font-mono font-semibold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                          {observations.length > 0 ? (
                            observations.map((row, idx) => (
                              <tr key={idx}>
                                <td className="px-4 py-2.5 text-slate-500">{idx + 1}</td>
                                {observationHeaders.map(h => (
                                  <td key={h} className="px-4 py-2.5">
                                    {String(row[h] ?? '--')}
                                  </td>
                                ))}
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={observationHeaders.length + 1}
                                className="px-4 py-6 text-center text-slate-500 font-sans"
                              >
                                Move sliders or ask the Lab Guide to adjust values, then click Record Reading.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Featured Simulations, About AI Simulation Lab, Free Access & Support Section */}
                  {siteConfig.showInfoShowcase && (
                    <div className="space-y-6 pt-2">
                      {/* Featured Simulations Showcase */}
                      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated p-4 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                              Featured Interactive Simulations
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Click any simulation below to launch it immediately in the live stage above.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsPresetModalOpen(true)}
                            className="px-3.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            View All 9 Labs
                          </button>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                          {PRESET_SPECS.filter(p =>
                            siteConfig.featuredSimIds.includes(p.simulation.modelId)
                          ).map(preset => {
                            const isActive = labSpec.simulation.modelId === preset.simulation.modelId;
                            return (
                              <div
                                key={preset.labId}
                                className={cn(
                                  'rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-3 bg-white dark:bg-slate-900/70 transition-all',
                                  isActive
                                    ? 'border-[#2563EB] shadow-[0_3px_0_0_#2563EB]'
                                    : 'border-slate-200 dark:border-slate-800 hover:border-[#FACC15]'
                                )}
                              >
                                <div className="flex items-start gap-3">
                                  <div className="w-20 h-16 rounded-xl overflow-hidden bg-white border border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-center">
                                    <ExperimentCartoonPicture modelId={preset.simulation.modelId} />
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <span className="inline-block text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-sky-950/60 text-[#2563EB] dark:text-sky-400">
                                      {preset.domain}
                                    </span>
                                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                                      {preset.labName}
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                      {preset.subtitle}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    loadPresetSpec(preset);
                                    workspaceMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className={cn(
                                    'w-full py-2 rounded-xl text-xs font-bold transition-all',
                                    isActive
                                      ? 'bg-[#2563EB] text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-[#FACC15] hover:text-slate-900 text-slate-800 dark:text-slate-200'
                                  )}
                                >
                                  {isActive ? 'Currently Running' : 'Launch Simulation'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* About AI Simulation Lab, How to Use & Support Email */}
                      <section className="grid lg:grid-cols-12 gap-5">
                        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated p-5 sm:p-6 space-y-4">
                          <div className="space-y-1.5">
                            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-[#2563EB]" />
                              {siteConfig.aboutTitle}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                              {siteConfig.aboutDescription}
                            </p>
                          </div>

                          <div className="space-y-2 pt-1">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              How to Use
                            </div>
                            <ol className="grid sm:grid-cols-2 gap-2.5">
                              {siteConfig.howToUseSteps.map((step, i) => (
                                <li
                                  key={i}
                                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5"
                                >
                                  <span className="w-5 h-5 rounded-md bg-[#2563EB] text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                                    {i + 1}
                                  </span>
                                  <span className="leading-relaxed">{step}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        </div>

                        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated p-5 sm:p-6 flex flex-col justify-between gap-4">
                          <div className="space-y-3">
                            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                              Free access &amp; support
                            </h3>

                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              All lab features are free. AI requests have a daily limit to stay within free provider quotas; no paid upgrade is required.
                            </p>

                            <button
                              type="button"
                              onClick={() => setCurrentView('pricing')}
                              className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-xs font-bold transition-all"
                            >
                              View free access details
                            </button>
                          </div>

                          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                              Support Email
                            </div>
                            <div className="flex items-center gap-2">
                              <a
                                href={`mailto:${siteConfig.supportEmail}`}
                                className="flex-1 min-w-0 inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-mono font-semibold text-[#2563EB] dark:text-sky-400 truncate"
                              >
                                <Mail className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{siteConfig.supportEmail}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(siteConfig.supportEmail);
                                  showToast('Support email copied');
                                }}
                                aria-label="Copy support email"
                                className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-slate-600 dark:text-slate-300 shrink-0"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </section>
                    </div>
                  )}
                </div>
              ) : activeTab === 'LabSpec & Audit' ? (
                <div className="max-w-5xl mx-auto space-y-6">
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
                          State-Preservation &amp; Validation Tests
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Verifies target identification, patch limits, version locking, and unrelated component preservation.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTestResults(runStatePreservationTestSuite())}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] shadow-[0_3px_0_0_#1E40AF] active:translate-y-[2px] active:shadow-none text-xs font-bold whitespace-nowrap"
                      >
                        <PlayCircle className="w-4 h-4" />
                        Run Verification Suite
                      </button>
                    </div>

                    {testResults && (
                      <div className="grid sm:grid-cols-2 gap-3 pt-2">
                        {testResults.map((res, i) => (
                          <div
                            key={i}
                            className={cn(
                              'p-3.5 rounded-xl border text-xs space-y-1',
                              res.passed
                                ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
                                : 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                            )}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span className="text-slate-900 dark:text-white">{res.criterion}</span>
                              <span
                                className={
                                  res.passed
                                    ? 'text-[#2563EB] dark:text-sky-400'
                                    : 'text-[#EF4444]'
                                }
                              >
                                {res.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400">{res.details}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Patch Audit Log &amp; Version History
                    </h3>
                    <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
                      {auditLog.map(item => (
                        <div
                          key={item.operationId}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.summary}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {item.operationId} · v{item.baseVersion} → v{item.resultingVersion}
                              {item.oldValue && item.newValue
                                ? ` · ${item.oldValue} → ${item.newValue}`
                                : ''}
                            </div>
                          </div>
                          <span
                            className={cn(
                              'font-mono text-[11px] font-bold shrink-0',
                              item.status === 'accepted'
                                ? 'text-[#2563EB] dark:text-sky-400'
                                : 'text-[#EF4444]'
                            )}
                          >
                            {item.status.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Active LabSpec Document (v{labSpec.version})
                      </h3>
                      <button
                        type="button"
                        onClick={exportLabSpecJSON}
                        className="px-3.5 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] text-xs font-bold"
                      >
                        Download JSON
                      </button>
                    </div>
                    <pre className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs font-mono overflow-x-auto max-h-96 custom-scrollbar text-slate-800 dark:text-slate-200">
                      {JSON.stringify(labSpec, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : (
                <div
                  dir={activeLangOption.rtl ? 'rtl' : 'ltr'}
                  className="max-w-4xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl lab-card-elevated p-5 sm:p-8 space-y-6 animate-fade-up"
                >
                  {activeTab === 'Theory & Aim' && (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <span className="text-xs font-mono font-semibold text-[#2563EB] dark:text-sky-400">
                          {reportLabels.language}: {activeLangOption.name} ({activeLangOption.nativeName})
                        </span>
                        {selectedLanguage !== 'en' && !translatedFields && (
                          <button
                            type="button"
                            disabled={translatingLang}
                            onClick={() => translateActiveLab(selectedLanguage)}
                            className="px-3 py-1 rounded-lg bg-[#2563EB] text-white text-xs font-bold"
                          >
                            {translatingLang ? 'Translating...' : `Translate to ${activeLangOption.nativeName}`}
                          </button>
                        )}
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">
                          {reportLabels.aim}
                        </h3>
                        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                          {displaySpec.aim}
                        </p>
                      </div>
                      <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">
                          {reportLabels.theory}
                        </h3>
                        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {displaySpec.theory}
                        </p>
                      </div>
                    </div>
                  )}

                  {activeTab === 'Procedure' && (
                    <div className="space-y-4">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {reportLabels.procedure}
                      </h3>
                      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {displaySpec.procedure}
                      </div>
                    </div>
                  )}

                  {activeTab === 'Observations' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          Observations
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={exportCSV}
                            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            CSV
                          </button>
                          <button
                            type="button"
                            onClick={exportExcelTSV}
                            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Excel
                          </button>
                          <button
                            type="button"
                            onClick={recordReading}
                            className="px-4 py-1.5 rounded-xl bg-[#2563EB] text-white border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-xs font-bold"
                          >
                            Record Reading
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-mono">#</th>
                              {observationHeaders.map(h => (
                                <th key={h} className="px-4 py-3 font-mono">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                            {observations.map((r, i) => (
                              <tr key={i}>
                                <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                                {observationHeaders.map(h => (
                                  <td key={h} className="px-4 py-3">
                                    {String(r[h] ?? '--')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                            {observations.length === 0 && (
                              <tr>
                                <td
                                  colSpan={observationHeaders.length + 1}
                                  className="px-4 py-8 text-center text-slate-400 font-sans"
                                >
                                  No observations recorded yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {activeTab === 'Calculations' && (
                    <div className="space-y-4">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        Calculated Lab Outputs
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-4">
                        {labSpec.outputs.map((o, idx) => (
                          <div
                            key={o.key}
                            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-1.5"
                          >
                            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {o.label}
                            </div>
                            {o.formulaText && (
                              <div className="text-xs font-mono text-[#2563EB] dark:text-sky-400">
                                {o.formulaText}
                              </div>
                            )}
                            <div
                              className={cn(
                                'text-xl font-bold font-mono tabular-nums',
                                outputValueColors[idx % outputValueColors.length]
                              )}
                            >
                              {o.value} <span className="text-xs font-normal text-slate-500">{o.unit}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'Viva Prep' && (
                    <div className="space-y-3">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">
                        {reportLabels.viva}
                      </h3>
                      {displaySpec.vivaQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="text-sm text-slate-800 dark:text-slate-200">
                            <span className="font-mono text-xs font-bold text-[#EF4444] mr-2">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {q}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingQuestion(q);
                              setIsChatOpen(true);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center"
                          >
                            Ask Lab Guide
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </main>
        )}

        {isChatOpen && currentView === 'lab' && (
          <>
            <div
              className="fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] z-40 xl:hidden"
              onClick={() => setIsChatOpen(false)}
              aria-hidden="true"
            />
            <ChatPanel
              labSpec={labSpec}
              selectedComponentId={selectedComponentId}
              preferredModel={platformConfig.tutorModel}
              preferredLanguage={selectedLanguage}
              getAuthToken={() => (user ? user.getIdToken() : Promise.resolve(null))}
              canUseAi={() => {
                if (!user) {
                  return {
                    allowed: false,
                    reason:
                      'Please sign in or create a free account to generate AI labs.'
                  };
                }
                if (isVerifiedAdminUser(user, profile)) return { allowed: true };
                if (platformConfig.maintenanceMode) {
                  return {
                    allowed: false,
                    reason: 'AI Lab Builder is currently in maintenance mode.'
                  };
                }
                if (usedAiToday >= effectiveDailyLimit) {
                  return {
                    allowed: false,
                    reason: `Your free daily AI limit (${effectiveDailyLimit}) has been reached. Try again tomorrow.`
                  };
                }
                return { allowed: true };
              }}
              onAiConsumed={() => {
                setServerAiUsedToday(c => c + 1);
                if (user && user.emailVerified) {
                  incrementUserAiUsage(user, profile)
                    .then(updated => {
                      if (updated) setProfile(updated);
                    })
                    .catch(() => {});
                }
              }}
              quotaBadge={
                user
                  ? `${usedAiToday}/${effectiveDailyLimit} · ${isUserProActive(profile) ? 'Pro' : trialStatus?.active ? 'Trial' : 'Free'}`
                  : 'Sign In: 10 Free'
              }
              onApplyLabSpec={(nextSpec, audit, isNew) => commitSpecChange(nextSpec, audit, isNew)}
              onRecordAudit={audit => {
                const nextAuditLog = [audit, ...auditLog].slice(0, 60);
                setAuditLog(nextAuditLog);
                persistParticularLabHistory(labSpec, nextAuditLog);
              }}
              onClose={() => setIsChatOpen(false)}
              initialQuestion={pendingQuestion}
              onClearInitialQuestion={() => setPendingQuestion(null)}
            />
          </>
        )}
      </div>

      {/* Illustrated Experiments Catalog Modal */}
      {isPresetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setIsPresetModalOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-fade-up"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#FACC15] border border-[#CA8A04] text-slate-900 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Choose an Illustrated Experiment
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPresetModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 grid grid-cols-1 min-[440px]:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 overflow-y-auto custom-scrollbar">
              {PRESET_SPECS.map(preset => (
                <button
                  key={preset.labId}
                  type="button"
                  onClick={() => loadPresetSpec(preset)}
                  className={cn(
                    'text-left p-3.5 rounded-2xl border-2 transition-all flex flex-col gap-2.5 bg-white dark:bg-slate-900 hover:-translate-y-0.5',
                    labSpec.simulation.modelId === preset.simulation.modelId
                      ? 'border-[#2563EB] shadow-[0_3px_0_0_#2563EB]'
                      : 'border-slate-200 dark:border-slate-800 hover:border-[#FACC15]'
                  )}
                >
                  <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-white border border-slate-100 dark:border-slate-800 flex items-center justify-center">
                    <ExperimentCartoonPicture modelId={preset.simulation.modelId} />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-semibold capitalize text-[#2563EB] dark:text-sky-400">
                      {preset.domain} · {preset.components.length} parts
                    </span>
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {preset.labName}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {preset.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Auth Sign-In & Sign-Up Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalAdminHint(false);
        }}
        onSuccess={msg => showToast(msg)}
        onRefreshVerification={refreshUserVerification}
        requireLoginOtp={siteConfig.requireLoginOtp}
        initialMode={authModalMode}
        adminLoginHint={authModalAdminHint}
        onOtpVerified={() => {
          setOtpSessionVerified(true);
          const current = auth.currentUser;
          if (authModalAdminHint && current && current.emailVerified) {
            ensureUserProfile(current)
              .then(p => {
                if (p) setProfile(p);
                if (isVerifiedAdminUser(current, p)) {
                  setCurrentView('admin');
                }
              })
              .catch(() => {});
          }
        }}
      />

      {/* Hidden Printable Report Ref for Unicode PDF Snapshot (and Interactive Report Modal) */}
      <div
        className={cn(
          isReportModalOpen
            ? 'fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4'
            : 'fixed -left-[9999px] top-0 pointer-events-none opacity-0'
        )}
        onClick={() => isReportModalOpen && setIsReportModalOpen(false)}
      >
        <div
          onClick={e => e.stopPropagation()}
          className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {reportLabels.reportTitle} ({activeLangOption.nativeName})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportHTMLReport}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                HTML
              </button>
              <button
                type="button"
                onClick={() => {
                  const win = window.open('', '_blank', 'width=860,height=720');
                  if (win) {
                    win.document.write(buildLocalizedReportHtml());
                    win.document.close();
                    win.focus();
                    win.print();
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={exportPDF}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-slate-50 dark:bg-slate-950">
            <div
              ref={reportContainerRef}
              dir={activeLangOption.rtl ? 'rtl' : 'ltr'}
              className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5"
            >
              <div className="border-b border-slate-200 pb-4">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                  {displaySpec.labName}
                </h1>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  {reportLabels.reportTitle} · {reportLabels.domain}: {displaySpec.domain.toUpperCase()} · {reportLabels.language}: {activeLangOption.name} ({activeLangOption.nativeName}) · v{displaySpec.version}
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.aim}</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{displaySpec.aim}</p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.theory}</h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{displaySpec.theory}</p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.procedure}</h3>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm text-slate-700 whitespace-pre-wrap">
                  {displaySpec.procedure}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.outputs}</h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {displaySpec.outputs.map(o => (
                    <div key={o.key} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                      <div className="font-semibold text-slate-700">{o.label}</div>
                      <div className="font-mono font-bold text-sm text-[#2563EB] mt-0.5">
                        {o.value} {o.unit}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {observations.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.observations}</h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-2 font-mono">#</th>
                          {observationHeaders.map(h => (
                            <th key={h} className="px-3 py-2 font-mono">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono">
                        {observations.map((r, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2">{i + 1}</td>
                            {observationHeaders.map(h => (
                              <td key={h} className="px-3 py-2">{String(r[h] ?? '--')}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.result}</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{displaySpec.result}</p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[#2563EB]">{reportLabels.viva}</h3>
                <ol className="list-decimal list-inside space-y-1 text-sm text-slate-700">
                  {displaySpec.vivaQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className={cn(
            'fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 z-[100] px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2',
            toastMessage.tone === 'error'
              ? 'bg-[#EF4444] border-[#B91C1C] text-white'
              : 'bg-slate-900 dark:bg-white border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
          )}
        >
          {toastMessage.tone === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#FACC15] shrink-0" />
          )}
          <span className="truncate">{toastMessage.text}</span>
        </div>
      )}
    </div>
  );
}
