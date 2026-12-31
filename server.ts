import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import { getApp, getApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();
if (fs.existsSync(path.join(process.cwd(), '.env.local'))) {
  dotenv.config({ path: path.join(process.cwd(), '.env.local'), override: true });
}
import {
  AuditRecord,
  ComponentType,
  LabComponent,
  LabDomain,
  LabSpec,
  PatchOperation,
  SimulationModelId,
  SiteControlConfig,
  UniversalCurveMode,
  UniversalOutputFormula,
  UniversalVisualStyle,
  UserTrialStatus
} from './src/types';
import { APPROVED_MODELS, METADATA_CATALOGUE } from './src/shared/metadataCatalogue';
import { runDeterministicSimulation } from './src/shared/simulationEngine';
import {
  applyValidatedPatch,
  resolveTargetComponent,
  validatePatch
} from './src/shared/patchEngine';
import { PRESET_SPECS } from './src/shared/presetSpecs';
import {
  enforceLabQualityHarness,
  inferVisualStyleForLab
} from './src/shared/labQualityHarness';
import { getLanguageOption, LAB_LANGUAGES } from './src/shared/languages';

const DEFAULT_WEBSITE_GMAIL = 'ailabsimulation.support@gmail.com';
const PRIMARY_ADMIN_EMAIL = 'vishvanathmokashi@gmail.com';
const OTP_VALIDITY_MS = 3 * 60 * 1000;
const OTP_VALIDITY_SEC = 180;
const OTP_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const OTP_SESSION_COOKIE = 'ailab_otp_session';
const DATA_DIR = path.join(process.cwd(), 'data');
const SITE_CONFIG_PATH = path.join(DATA_DIR, 'site-config.json');
const USER_TRIALS_PATH = path.join(DATA_DIR, 'user-trials.json');
const USER_USAGE_PATH = path.join(DATA_DIR, 'user-usage.json');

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
  supportEmail: DEFAULT_WEBSITE_GMAIL,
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

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sanitizeSiteConfig(raw: Partial<SiteControlConfig>): SiteControlConfig {
  const validPresetIds = new Set(PRESET_SPECS.map(p => p.simulation.modelId));
  const steps = Array.isArray(raw.howToUseSteps)
    ? raw.howToUseSteps
        .map(s => String(s || '').trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 8)
    : DEFAULT_SITE_CONFIG.howToUseSteps;

  const featured = Array.isArray(raw.featuredSimIds)
    ? raw.featuredSimIds
        .map(id => String(id || '').trim())
        .filter(id => validPresetIds.has(id as SimulationModelId))
    : DEFAULT_SITE_CONFIG.featuredSimIds;

  const validLangCodes = new Set(LAB_LANGUAGES.map(l => l.code));
  const enabledLangs = Array.isArray(raw.enabledLanguages)
    ? raw.enabledLanguages
        .map(c => String(c || '').trim())
        .filter(c => validLangCodes.has(c as any))
    : DEFAULT_SITE_CONFIG.enabledLanguages!;
  const defaultLang = validLangCodes.has(String(raw.defaultLanguage || '') as any)
    ? String(raw.defaultLanguage)
    : 'en';

  return {
    siteName: String(raw.siteName || DEFAULT_SITE_CONFIG.siteName).trim().slice(0, 60) || DEFAULT_SITE_CONFIG.siteName,
    heroTitle: String(raw.heroTitle || DEFAULT_SITE_CONFIG.heroTitle).trim().slice(0, 120) || DEFAULT_SITE_CONFIG.heroTitle,
    heroSubtitle: String(raw.heroSubtitle || DEFAULT_SITE_CONFIG.heroSubtitle).trim().slice(0, 320) || DEFAULT_SITE_CONFIG.heroSubtitle,
    aboutTitle: String(raw.aboutTitle || DEFAULT_SITE_CONFIG.aboutTitle).trim().slice(0, 120) || DEFAULT_SITE_CONFIG.aboutTitle,
    aboutDescription: String(raw.aboutDescription || DEFAULT_SITE_CONFIG.aboutDescription).trim().slice(0, 600) || DEFAULT_SITE_CONFIG.aboutDescription,
    howToUseSteps: steps.length > 0 ? steps : DEFAULT_SITE_CONFIG.howToUseSteps,
    supportEmail: String(raw.supportEmail || DEFAULT_SITE_CONFIG.supportEmail).trim().slice(0, 160) || DEFAULT_SITE_CONFIG.supportEmail,
    featuredSimIds: featured.length > 0 ? featured : DEFAULT_SITE_CONFIG.featuredSimIds,
    showInfoShowcase: raw.showInfoShowcase !== undefined ? Boolean(raw.showInfoShowcase) : DEFAULT_SITE_CONFIG.showInfoShowcase,
    showAdminButton: raw.showAdminButton !== undefined ? Boolean(raw.showAdminButton) : DEFAULT_SITE_CONFIG.showAdminButton,
    requireLoginOtp: raw.requireLoginOtp !== undefined ? Boolean(raw.requireLoginOtp) : DEFAULT_SITE_CONFIG.requireLoginOtp,
    freeTrialEnabled: raw.freeTrialEnabled !== undefined ? Boolean(raw.freeTrialEnabled) : DEFAULT_SITE_CONFIG.freeTrialEnabled,
    freeTrialDays: Math.max(1, Math.min(30, Math.round(Number(raw.freeTrialDays ?? DEFAULT_SITE_CONFIG.freeTrialDays) || 2))),
    freeTrialDailyAiLimit: Math.max(1, Math.min(10000, Math.round(Number(raw.freeTrialDailyAiLimit ?? DEFAULT_SITE_CONFIG.freeTrialDailyAiLimit) || 25))),
    freeTrialTitle: String(raw.freeTrialTitle || DEFAULT_SITE_CONFIG.freeTrialTitle).trim().slice(0, 80) || DEFAULT_SITE_CONFIG.freeTrialTitle,
    freeTrialDescription: String(raw.freeTrialDescription || DEFAULT_SITE_CONFIG.freeTrialDescription).trim().slice(0, 280) || DEFAULT_SITE_CONFIG.freeTrialDescription,
    defaultLanguage: defaultLang,
    enabledLanguages: enabledLangs.length > 0 ? enabledLangs : ['en'],
    allowUserLanguageSelection:
      raw.allowUserLanguageSelection !== undefined
        ? Boolean(raw.allowUserLanguageSelection)
        : true,
    updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
    updatedBy: raw.updatedBy ? String(raw.updatedBy).slice(0, 160) : undefined
  };
}

function readSiteConfig(): SiteControlConfig {
  try {
    if (!fs.existsSync(SITE_CONFIG_PATH)) return DEFAULT_SITE_CONFIG;
    const parsed = JSON.parse(fs.readFileSync(SITE_CONFIG_PATH, 'utf-8')) as Partial<SiteControlConfig>;
    return sanitizeSiteConfig(parsed);
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

function writeSiteConfig(cfg: SiteControlConfig) {
  ensureDataDir();
  fs.writeFileSync(SITE_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
}

interface StoredTrialEntry {
  uid: string;
  email: string;
  activatedAtMs: number;
  expiresAtMs: number;
  trialDays: number;
  dailyAiLimit: number;
}

function readUserTrials(): Record<string, StoredTrialEntry> {
  try {
    if (!fs.existsSync(USER_TRIALS_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(USER_TRIALS_PATH, 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredTrialEntry>) : {};
  } catch {
    return {};
  }
}

function writeUserTrials(trials: Record<string, StoredTrialEntry>) {
  ensureDataDir();
  fs.writeFileSync(USER_TRIALS_PATH, JSON.stringify(trials, null, 2), 'utf-8');
}

function buildTrialStatus(entry: StoredTrialEntry | undefined, siteCfg: SiteControlConfig): UserTrialStatus {
  if (!entry) {
    return {
      hasUsedTrial: false,
      active: false,
      activatedAtMs: 0,
      expiresAtMs: 0,
      trialDays: siteCfg.freeTrialDays,
      dailyAiLimit: siteCfg.freeTrialDailyAiLimit
    };
  }
  return {
    hasUsedTrial: true,
    active: entry.expiresAtMs > Date.now(),
    activatedAtMs: entry.activatedAtMs,
    expiresAtMs: entry.expiresAtMs,
    trialDays: entry.trialDays,
    dailyAiLimit: entry.dailyAiLimit
  };
}

interface StoredUsageEntry {
  dateKey: string;
  count: number;
}

function readUserUsageMap(): Record<string, StoredUsageEntry> {
  try {
    if (!fs.existsSync(USER_USAGE_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(USER_USAGE_PATH, 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredUsageEntry>) : {};
  } catch {
    return {};
  }
}

function writeUserUsageMap(map: Record<string, StoredUsageEntry>) {
  ensureDataDir();
  fs.writeFileSync(USER_USAGE_PATH, JSON.stringify(map, null, 2), 'utf-8');
}

function getServerUserDailyAiCount(uid: string): number {
  const todayKey = new Date().toISOString().slice(0, 10);
  const map = readUserUsageMap();
  const entry = map[uid];
  if (!entry || entry.dateKey !== todayKey) return 0;
  return Number(entry.count || 0);
}

function incrementServerUserDailyAiCount(uid: string): number {
  const todayKey = new Date().toISOString().slice(0, 10);
  const map = readUserUsageMap();
  const prev = map[uid];
  const nextCount = prev && prev.dateKey === todayKey ? Number(prev.count || 0) + 1 : 1;
  map[uid] = { dateKey: todayKey, count: nextCount };
  writeUserUsageMap(map);
  return nextCount;
}

const DEFAULT_FREE_DAILY_AI_LIMIT = 10;
const DEFAULT_PRO_DAILY_AI_LIMIT = 100;
const inFlightAiRequestsByUid = new Map<string, number>();

interface CachedPlatformLimits {
  freeDailyAiLimit: number;
  proDailyAiLimit: number;
  expiresAtMs: number;
}
let platformLimitsCache: CachedPlatformLimits | null = null;

async function getServerDailyAiLimitForUser(uid: string): Promise<number> {
  const now = Date.now();
  let freeLimit = DEFAULT_FREE_DAILY_AI_LIMIT;
  let proLimit = DEFAULT_PRO_DAILY_AI_LIMIT;
  let userOverride: number | null = null;
  let userIsPro = false;

  if (platformLimitsCache && now < platformLimitsCache.expiresAtMs) {
    freeLimit = platformLimitsCache.freeDailyAiLimit;
    proLimit = platformLimitsCache.proDailyAiLimit;
  } else if (now >= adminFirestoreBackoffUntilMs) {
    try {
      const cfg = loadFirebaseAppletConfig();
      if (cfg?.projectId) {
        const adminApp = getApps().length ? getApp() : initializeAdminApp({ projectId: cfg.projectId });
        const db = cfg.firestoreDatabaseId
          ? getAdminFirestore(adminApp, cfg.firestoreDatabaseId)
          : getAdminFirestore(adminApp);
        const configSnap = await withTimeout(db.doc('platform_config/global').get(), 2000);
        if (configSnap.exists) {
          const data = configSnap.data();
          if (typeof data?.freeDailyAiLimit === 'number' && Number.isFinite(data.freeDailyAiLimit)) {
            freeLimit = Math.max(0, Math.min(10000, Math.round(data.freeDailyAiLimit)));
          }
          if (typeof data?.proDailyAiLimit === 'number' && Number.isFinite(data.proDailyAiLimit)) {
            proLimit = Math.max(1, Math.min(100000, Math.round(data.proDailyAiLimit)));
          }
        }
        platformLimitsCache = {
          freeDailyAiLimit: freeLimit,
          proDailyAiLimit: proLimit,
          expiresAtMs: now + 15_000
        };
      }
    } catch {
      adminFirestoreBackoffUntilMs = now + 5 * 60_000;
    }
  }

  if (now >= adminFirestoreBackoffUntilMs) {
    try {
      const cfg = loadFirebaseAppletConfig();
      if (cfg?.projectId) {
        const adminApp = getApps().length ? getApp() : initializeAdminApp({ projectId: cfg.projectId });
        const db = cfg.firestoreDatabaseId
          ? getAdminFirestore(adminApp, cfg.firestoreDatabaseId)
          : getAdminFirestore(adminApp);
        const userSnap = await withTimeout(db.doc(`users/${uid}`).get(), 2000);
        if (userSnap.exists) {
          const profile = userSnap.data();
          if (
            typeof profile?.dailyAiLimitOverride === 'number' &&
            Number.isFinite(profile.dailyAiLimitOverride) &&
            profile.dailyAiLimitOverride >= 0
          ) {
            userOverride = Math.round(profile.dailyAiLimitOverride);
          }
          userIsPro =
            profile?.plan === 'pro_monthly' &&
            profile?.planStatus === 'active' &&
            (profile?.planExpiresAtMs === 0 || Number(profile?.planExpiresAtMs) > now);
        }
      }
    } catch {
      adminFirestoreBackoffUntilMs = now + 5 * 60_000;
    }
  }

  if (userOverride !== null) return userOverride;
  if (userIsPro) return proLimit;

  const trialEntry = readUserTrials()[uid];
  if (trialEntry && trialEntry.expiresAtMs > now && Number.isFinite(trialEntry.dailyAiLimit)) {
    return Math.max(1, Math.round(trialEntry.dailyAiLimit));
  }

  return freeLimit;
}

async function reserveDailyAiQuota(uid: string): Promise<{
  allowed: boolean;
  usedToday: number;
  dailyLimit: number;
  release: () => void;
}> {
  const dailyLimit = await getServerDailyAiLimitForUser(uid);
  const usedToday = getServerUserDailyAiCount(uid);
  const inFlight = inFlightAiRequestsByUid.get(uid) || 0;
  if (usedToday + inFlight >= dailyLimit) {
    return { allowed: false, usedToday, dailyLimit, release: () => {} };
  }
  inFlightAiRequestsByUid.set(uid, inFlight + 1);
  let released = false;
  return {
    allowed: true,
    usedToday,
    dailyLimit,
    release: () => {
      if (released) return;
      released = true;
      const current = inFlightAiRequestsByUid.get(uid) || 0;
      if (current <= 1) inFlightAiRequestsByUid.delete(uid);
      else inFlightAiRequestsByUid.set(uid, current - 1);
    }
  };
}

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as FirebaseAppletConfig;
      if (raw?.projectId && raw.projectId !== 'remixed-project-id') return raw;
    }
  } catch {
    // Fall through to environment variables
  }
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envProjectId && envProjectId !== 'your-firebase-project-id') {
    return {
      projectId: envProjectId,
      firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID?.trim() || undefined
    };
  }
  return null;
}

function getFirebaseAdminAuth() {
  const cfg = loadFirebaseAppletConfig();
  if (!cfg?.projectId) return null;
  const adminApp = getApps().length
    ? getApp()
    : initializeAdminApp({ projectId: cfg.projectId });
  return getAdminAuth(adminApp);
}

let manualTestingCache: { value: boolean; expiresAtMs: number } | null = null;
let adminFirestoreBackoffUntilMs = 0;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Firestore Admin timeout')), ms);
    promise.then(
      val => {
        clearTimeout(timer);
        resolve(val);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function isManualTestingModeEnabled(): Promise<boolean> {
  const now = Date.now();
  if (manualTestingCache && now < manualTestingCache.expiresAtMs) {
    return manualTestingCache.value;
  }
  if (now < adminFirestoreBackoffUntilMs) {
    return false;
  }
  try {
    const cfg = loadFirebaseAppletConfig();
    if (!cfg?.projectId) return false;
    const adminApp = getApps().length ? getApp() : initializeAdminApp({ projectId: cfg.projectId });
    const db = cfg.firestoreDatabaseId
      ? getAdminFirestore(adminApp, cfg.firestoreDatabaseId)
      : getAdminFirestore(adminApp);
    const snap = await withTimeout(db.doc('platform_config/global').get(), 2000);
    const enabled = snap.exists && snap.data()?.manualTestingMode === true;
    manualTestingCache = { value: enabled, expiresAtMs: now + 15_000 };
    return enabled;
  } catch {
    adminFirestoreBackoffUntilMs = now + 5 * 60_000;
    return false;
  }
}

function parseGeminiJson<T = any>(rawText: string | undefined): T {
  const cleaned = (rawText || '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

async function verifyBearerUser(req: express.Request): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'configured';
  return `${local.slice(0, 2)}***@${domain}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function isVerifiedAdminToken(decoded: DecodedIdToken | null): Promise<boolean> {
  if (!decoded || !decoded.email_verified || !decoded.email) return false;
  if (decoded.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) return true;
  if (Date.now() < adminFirestoreBackoffUntilMs) return false;
  try {
    const cfg = loadFirebaseAppletConfig();
    if (!cfg?.projectId) return false;
    const adminApp = getApps().length ? getApp() : initializeAdminApp({ projectId: cfg.projectId });
    const db = cfg.firestoreDatabaseId
      ? getAdminFirestore(adminApp, cfg.firestoreDatabaseId)
      : getAdminFirestore(adminApp);
    const snap = await withTimeout(db.doc(`admins/${decoded.uid}`).get(), 2000);
    return snap.exists;
  } catch {
    adminFirestoreBackoffUntilMs = Date.now() + 5 * 60_000;
    return false;
  }
}

function hasBearerHeader(req: express.Request): boolean {
  const authHeader = req.headers.authorization;
  return Boolean(authHeader && authHeader.startsWith('Bearer ') && authHeader.slice(7).trim().length > 0);
}

interface SmtpConfig {
  user: string;
  pass: string;
  host: string;
  port: number;
  adminEmail: string;
}

function getSmtpConfig(): SmtpConfig {
  return {
    user: process.env.SMTP_USER || process.env.WEBSITE_GMAIL || DEFAULT_WEBSITE_GMAIL,
    pass: process.env.SMTP_PASS || '',
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    adminEmail: process.env.ADMIN_NOTIFY_EMAIL || PRIMARY_ADMIN_EMAIL
  };
}

function createSmtpTransporter(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    }
  });
}

function getEmailSenderAddress(smtp = getSmtpConfig()): string | null {
  const configuredAddress = process.env.BREVO_API_KEY
    ? process.env.EMAIL_FROM || ''
    : process.env.EMAIL_FROM || smtp.user;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredAddress)
    ? configuredAddress
    : null;
}

function hasEmailDeliveryConfigured(): boolean {
  const smtp = getSmtpConfig();
  return Boolean(
    getEmailSenderAddress(smtp) &&
      (process.env.BREVO_API_KEY || (smtp.user && smtp.pass))
  );
}

async function sendEmail(message: {
  fromName: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}): Promise<void> {
  const smtp = getSmtpConfig();
  const brevoApiKey = process.env.BREVO_API_KEY;
  const senderEmail = getEmailSenderAddress(smtp);
  if (!senderEmail) {
    throw new Error('EMAIL_FROM must be a valid, provider-authorized sender email address.');
  }

  if (brevoApiKey) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({
        sender: { name: message.fromName, email: senderEmail },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        ...(message.html ? { htmlContent: message.html } : {}),
        ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {})
      })
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Brevo email delivery failed (${response.status}): ${details.slice(0, 500)}`);
    }
    return;
  }

  if (!smtp.user || !smtp.pass) {
    throw new Error('Configure BREVO_API_KEY and EMAIL_FROM, or SMTP_USER and SMTP_PASS, to send email.');
  }

  await createSmtpTransporter(smtp).sendMail({
    from: `"${message.fromName}" <${senderEmail}>`,
    to: message.to,
    subject: message.subject,
    text: message.text,
    ...(message.html ? { html: message.html } : {}),
    ...(message.replyTo ? { replyTo: message.replyTo } : {})
  });
}

function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, number[]>();
  return (key: string): { allowed: boolean; retryAfterSec: number } => {
    const now = Date.now();
    const windowStart = now - windowMs;
    const recent = (hits.get(key) || []).filter(ts => ts > windowStart);
    if (recent.length >= maxRequests) {
      const oldest = recent[0];
      hits.set(key, recent);
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      };
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, list] of hits.entries()) {
        if (list.every(ts => ts <= windowStart)) hits.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  };
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const serverStartedAtMs = Date.now();
  const checkAiRateLimit = createRateLimiter(60_000, 30);
  const checkAuthEmailRateLimit = createRateLimiter(60_000, 10);
  const recentSignInNoticeByUid = new Map<string, number>();
  type OtpPurpose = 'login' | 'register' | 'admin_login';
  const loginOtpStore = new Map<
    string,
    { otpHash: string; expiresAtMs: number; attempts: number; email: string; purpose: OtpPurpose }
  >();
  const otpVerifiedSessions = new Map<
    string,
    { email: string; purpose: OtpPurpose; verifiedAtMs: number; expiresAtMs: number }
  >();
  const otpSecretSalt = process.env.OTP_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

  function parseCookies(req: express.Request): Record<string, string> {
    const raw = req.headers.cookie;
    if (!raw) return {};
    const out: Record<string, string> = {};
    for (const part of raw.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (!k) continue;
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
    return out;
  }

  function signOtpSessionCookie(uid: string, email: string, purpose: OtpPurpose, expiresAtMs: number): string {
    const payload = Buffer.from(
      JSON.stringify({ uid, email: email.toLowerCase(), purpose, exp: expiresAtMs }),
      'utf-8'
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', otpSecretSalt)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyOtpSessionCookie(
    token: string | undefined,
    expectedUid: string
  ): { uid: string; email: string; purpose: OtpPurpose; exp: number } | null {
    if (!token) return null;
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expectedSig = crypto
      .createHmac('sha256', otpSecretSalt)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        uid?: string;
        email?: string;
        purpose?: OtpPurpose;
        exp?: number;
      };
      if (!parsed.uid || parsed.uid !== expectedUid) return null;
      if (!parsed.exp || Date.now() > parsed.exp) return null;
      return {
        uid: parsed.uid,
        email: String(parsed.email || ''),
        purpose: parsed.purpose || 'login',
        exp: parsed.exp
      };
    } catch {
      return null;
    }
  }

  function setOtpSessionCookieHeader(req: express.Request, res: express.Response, value: string, maxAgeSec: number) {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const parts = [
      `${OTP_SESSION_COOKIE}=${encodeURIComponent(value)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
    ];
    if (isHttps) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const smtp = getSmtpConfig();
    const firebaseCfg = loadFirebaseAppletConfig();
    res.json({
      ok: true,
      status: 'healthy',
      uptimeSeconds: Math.floor((Date.now() - serverStartedAtMs) / 1000),
      timestamp: Date.now(),
      firebaseProjectId: firebaseCfg?.projectId || null,
      firebaseAuthReady: Boolean(getFirebaseAdminAuth()),
      services: {
        gemini: Boolean(process.env.GEMINI_API_KEY),
        email: hasEmailDeliveryConfigured()
      }
    });
  });

  const aiIntentSchema = {
    type: Type.OBJECT,
    properties: {
      intent: {
        type: Type.STRING,
        description:
          'One of: QUESTION, CREATE_LAB, UPDATE_COMPONENT, ADD_COMPONENT, REMOVE_COMPONENT, MOVE_COMPONENT, CONNECT, DISCONNECT'
      },
      answer: {
        type: Type.STRING,
        description: 'Direct scientific explanation if intent is QUESTION.'
      },
      targetQuery: {
        type: Type.STRING,
        description: 'Target component ID, label (e.g. R1, V1, S1, VAR1), or type name.'
      },
      secondTargetQuery: {
        type: Type.STRING,
        description: 'Second target component ID or label for CONNECT / DISCONNECT.'
      },
      property: {
        type: Type.STRING,
        description:
          'Property key to update: voltage, resistance, capacitance, closed, length, mass, initialAngle, gravity, stiffness, displacement, velocity, angle, temperature, volume, moles, baseAdded, baseMolarity, acidVolume, acidMolarity, incidentAngle, wavelength, n1, n2, frequency, amplitude, waveSpeed, value.'
      },
      numericValue: { type: Type.NUMBER },
      booleanValue: { type: Type.BOOLEAN },
      unit: { type: Type.STRING },
      componentType: {
        type: Type.STRING,
        description:
          'For ADD_COMPONENT: power_source, resistor, capacitor, switch, ammeter, voltmeter, pendulum_bob, spring, mass_block, launcher, environment, sensor, gas_chamber, burette, flask, light_source, prism_medium, wave_generator, param_node.'
      },
      newLabel: { type: Type.STRING },
      moveDirection: {
        type: Type.STRING,
        description: 'For MOVE_COMPONENT: left, right, up, down, or center.'
      },
      positionX: { type: Type.NUMBER },
      positionY: { type: Type.NUMBER },
      createModelId: {
        type: Type.STRING,
        description:
          'For CREATE_LAB: ohms_law, rc_circuit, pendulum, spring_mass, projectile, ideal_gas, acid_base_titration, optics_refraction, wave_motion, or universal_stem for any other chemistry/physics/biology/thermo topic.'
      },
      createDomain: {
        type: Type.STRING,
        description:
          'physics, electrical, electronics, mechanics, chemistry, optics, thermodynamics, or biology.'
      },
      createTitle: { type: Type.STRING },
      createAim: { type: Type.STRING },
      createTheory: { type: Type.STRING },
      createProcedure: { type: Type.STRING },
      createResult: { type: Type.STRING },
      createVivaQuestions: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      },
      createComponents: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            label: { type: Type.STRING },
            voltage: { type: Type.NUMBER },
            resistance: { type: Type.NUMBER },
            capacitance: { type: Type.NUMBER },
            closed: { type: Type.BOOLEAN },
            length: { type: Type.NUMBER },
            mass: { type: Type.NUMBER },
            initialAngle: { type: Type.NUMBER },
            gravity: { type: Type.NUMBER },
            stiffness: { type: Type.NUMBER },
            displacement: { type: Type.NUMBER },
            velocity: { type: Type.NUMBER },
            angle: { type: Type.NUMBER },
            temperature: { type: Type.NUMBER },
            volume: { type: Type.NUMBER },
            moles: { type: Type.NUMBER },
            baseAdded: { type: Type.NUMBER },
            baseMolarity: { type: Type.NUMBER },
            acidVolume: { type: Type.NUMBER },
            acidMolarity: { type: Type.NUMBER },
            incidentAngle: { type: Type.NUMBER },
            wavelength: { type: Type.NUMBER },
            n1: { type: Type.NUMBER },
            n2: { type: Type.NUMBER },
            frequency: { type: Type.NUMBER },
            amplitude: { type: Type.NUMBER },
            waveSpeed: { type: Type.NUMBER }
          },
          required: ['type']
        }
      },
      universalVisualStyle: {
        type: Type.STRING,
        description: 'For universal_stem: beaker, optics, wave, thermal, mechanics, or circuit.'
      },
      universalCurveMode: {
        type: Type.STRING,
        description: 'For universal_stem: linear, inverse, quadratic, exponential, sine, or sigmoid.'
      },
      universalParams: {
        type: Type.ARRAY,
        description: '2 to 4 adjustable parameters for universal_stem.',
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            unit: { type: Type.STRING },
            value: { type: Type.NUMBER },
            min: { type: Type.NUMBER },
            max: { type: Type.NUMBER },
            step: { type: Type.NUMBER }
          },
          required: ['label', 'value', 'min', 'max']
        }
      },
      universalOutputs: {
        type: Type.ARRAY,
        description: '1 to 3 deterministic calculated outputs for universal_stem.',
        items: {
          type: Type.OBJECT,
          properties: {
            key: { type: Type.STRING },
            label: { type: Type.STRING },
            unit: { type: Type.STRING },
            formulaText: { type: Type.STRING },
            mode: { type: Type.STRING, description: 'product, ratio, power, exponential_decay, or sum' },
            coefficient: { type: Type.NUMBER },
            xIndex: { type: Type.NUMBER },
            yIndex: { type: Type.NUMBER },
            xPower: { type: Type.NUMBER },
            yPower: { type: Type.NUMBER }
          },
          required: ['key', 'label', 'unit', 'formulaText', 'mode', 'coefficient', 'xIndex']
        }
      },
      graphXLabel: { type: Type.STRING },
      graphYLabel: { type: Type.STRING }
    },
    required: ['intent']
  };

  function getAiClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return null;
    return new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }

  function buildValidatedLabSpecFromProposal(proposal: any, userPrompt: string): LabSpec {
    const rawModelId = String(proposal.createModelId || 'ohms_law') as SimulationModelId;
    const modelId: SimulationModelId = APPROVED_MODELS[rawModelId] ? rawModelId : 'universal_stem';

    if (modelId === 'universal_stem') {
      const validDomains: LabDomain[] = [
        'physics',
        'electrical',
        'electronics',
        'mechanics',
        'chemistry',
        'optics',
        'thermodynamics',
        'biology'
      ];
      const domain: LabDomain = validDomains.includes(proposal.createDomain)
        ? proposal.createDomain
        : 'physics';

      const validStyles: UniversalVisualStyle[] = [
        'beaker',
        'optics',
        'wave',
        'thermal',
        'mechanics',
        'circuit'
      ];
      const visualStyle: UniversalVisualStyle = validStyles.includes(proposal.universalVisualStyle)
        ? proposal.universalVisualStyle
        : inferVisualStyleForLab(
            domain,
            `${proposal.createTitle || ''} ${userPrompt}`
          );

      const validCurves: UniversalCurveMode[] = [
        'linear',
        'inverse',
        'quadratic',
        'exponential',
        'sine',
        'sigmoid'
      ];
      const curveMode: UniversalCurveMode = validCurves.includes(proposal.universalCurveMode)
        ? proposal.universalCurveMode
        : 'linear';

      const rawParams = Array.isArray(proposal.universalParams) && proposal.universalParams.length > 0
        ? proposal.universalParams.slice(0, 4)
        : [
            { label: 'Input Variable X', unit: 'units', value: 10, min: 1, max: 50, step: 1 },
            { label: 'Scale Factor Y', unit: 'units', value: 2, min: 0.5, max: 10, step: 0.5 }
          ];

      const components: LabComponent[] = rawParams.map((p: any, idx: number) => {
        const min = typeof p.min === 'number' && isFinite(p.min) ? p.min : 0;
        const max = typeof p.max === 'number' && isFinite(p.max) && p.max > min ? p.max : min + 100;
        const rawVal = typeof p.value === 'number' && isFinite(p.value) ? p.value : (min + max) / 2;
        const clamped = Math.max(min, Math.min(max, rawVal));
        return {
          id: `param_${String(idx + 1).padStart(2, '0')}`,
          type: 'param_node' as ComponentType,
          label: String(p.label || `Param ${idx + 1}`).slice(0, 48),
          properties: {
            value: clamped,
            unit: String(p.unit || '').slice(0, 16)
          },
          position: {
            x: idx % 2 === 0 ? 130 : 670,
            y: idx < 2 ? 140 : 280
          }
        };
      });

      const controls = rawParams.map((p: any, idx: number) => {
        const min = typeof p.min === 'number' && isFinite(p.min) ? p.min : 0;
        const max = typeof p.max === 'number' && isFinite(p.max) && p.max > min ? p.max : min + 100;
        const step =
          typeof p.step === 'number' && p.step > 0 ? p.step : Number(((max - min) / 50).toFixed(3)) || 1;
        return {
          id: `ctrl_param_${idx + 1}`,
          componentId: `param_${String(idx + 1).padStart(2, '0')}`,
          property: 'value',
          label: String(p.label || `Parameter ${idx + 1}`).slice(0, 48),
          min,
          max,
          step,
          unit: String(p.unit || '').slice(0, 16)
        };
      });

      const validModes: UniversalOutputFormula['mode'][] = [
        'product',
        'ratio',
        'power',
        'exponential_decay',
        'sum'
      ];
      const rawOutputs: UniversalOutputFormula[] =
        Array.isArray(proposal.universalOutputs) && proposal.universalOutputs.length > 0
          ? proposal.universalOutputs.slice(0, 3).map((o: any, i: number) => ({
              key: String(o.key || `output_${i + 1}`).replace(/[^a-zA-Z0-9_]/g, ''),
              label: String(o.label || `Measured Output ${i + 1}`).slice(0, 48),
              unit: String(o.unit || '').slice(0, 16),
              formulaText: String(o.formulaText || 'Y = k · X').slice(0, 48),
              mode: validModes.includes(o.mode) ? o.mode : 'product',
              coefficient: typeof o.coefficient === 'number' && isFinite(o.coefficient) ? o.coefficient : 1,
              xIndex: Math.max(0, Math.min(components.length - 1, Math.round(Number(o.xIndex ?? 0)))),
              yIndex:
                o.yIndex !== undefined
                  ? Math.max(0, Math.min(components.length - 1, Math.round(Number(o.yIndex))))
                  : undefined,
              xPower: typeof o.xPower === 'number' && isFinite(o.xPower) ? o.xPower : 1,
              yPower: typeof o.yPower === 'number' && isFinite(o.yPower) ? o.yPower : 1
            }))
          : [
              {
                key: 'primaryOutput',
                label: 'Resulting Quantity',
                unit: 'units',
                formulaText: 'Y = X₁ × X₂',
                mode: 'product',
                coefficient: 1,
                xIndex: 0,
                yIndex: components.length > 1 ? 1 : 0
              }
            ];

      const spec: LabSpec = {
        schemaVersion: '1.0',
        labId: `LAB_${Date.now().toString(36).toUpperCase()}`,
        version: 1,
        labName: String(proposal.createTitle || userPrompt.slice(0, 60)),
        domain,
        subtitle: `Custom AI simulation · ${userPrompt.slice(0, 64)}`,
        aim: String(proposal.createAim || `To investigate ${userPrompt}.`),
        theory: String(proposal.createTheory || 'Interactive physical/chemical mathematical model generated in real time.'),
        procedure: String(
          proposal.createProcedure ||
            '1. Adjust each parameter slider on the left.\n2. Observe the apparatus animation and live calculations.\n3. Record readings and inspect the characteristic curve.'
        ),
        result: String(proposal.createResult || 'Dependent response obeys the formulated scientific law.'),
        vivaQuestions:
          Array.isArray(proposal.createVivaQuestions) && proposal.createVivaQuestions.length > 0
            ? proposal.createVivaQuestions.slice(0, 4).map((q: any) => String(q))
            : [`How does changing ${controls[0]?.label || 'the primary variable'} affect the result?`],
        components,
        connections: [],
        controls,
        outputs: [],
        simulation: {
          modelId: 'universal_stem',
          settings: {},
          universalConfig: {
            visualStyle,
            curveMode,
            apparatusSummary: String(proposal.createTitle || userPrompt),
            outputs: rawOutputs
          }
        },
        graph: {
          xKey: 'xParam',
          yKey: 'yResponse',
          xLabel: String(proposal.graphXLabel || `${controls[0]?.label || 'Input'} (${controls[0]?.unit || ''})`),
          yLabel: String(proposal.graphYLabel || `${rawOutputs[0]?.label || 'Output'} (${rawOutputs[0]?.unit || ''})`)
        }
      };

      return enforceLabQualityHarness(spec).spec;
    }

    const baseTemplate =
      PRESET_SPECS.find(p => p.simulation.modelId === modelId) || PRESET_SPECS[0];

    const spec: LabSpec = JSON.parse(JSON.stringify(baseTemplate));
    spec.labId = `LAB_${Date.now().toString(36).toUpperCase()}`;
    spec.version = 1;
    spec.labName = proposal.createTitle || baseTemplate.labName;
    spec.subtitle = `Generated from: ${userPrompt.slice(0, 72)}`;
    spec.aim = proposal.createAim || baseTemplate.aim;
    spec.theory = proposal.createTheory || baseTemplate.theory;
    spec.procedure = proposal.createProcedure || baseTemplate.procedure;
    spec.result = proposal.createResult || baseTemplate.result;
    if (Array.isArray(proposal.createVivaQuestions) && proposal.createVivaQuestions.length > 0) {
      spec.vivaQuestions = proposal.createVivaQuestions.slice(0, 4).map((q: any) => String(q));
    }

    if (Array.isArray(proposal.createComponents) && proposal.createComponents.length > 0) {
      const allowed = new Set(APPROVED_MODELS[modelId].allowedComponents);
      const validatedComps: LabComponent[] = [];
      const typeCounters: Record<string, number> = {};

      proposal.createComponents.forEach((item: any, idx: number) => {
        const cType = item.type as ComponentType;
        if (!METADATA_CATALOGUE[cType] || !allowed.has(cType)) return;
        const meta = METADATA_CATALOGUE[cType];
        typeCounters[cType] = (typeCounters[cType] || 0) + 1;
        const count = typeCounters[cType];
        const id = `${cType}_${String(count).padStart(2, '0')}`;
        const label = item.label || `${meta.defaultLabelPrefix}${count}`;
        const props: Record<string, number | boolean | string> = {};

        meta.properties.forEach(p => {
          const raw = item[p.key];
          if (p.type === 'number' && typeof raw === 'number' && isFinite(raw)) {
            const clamped = Math.max(p.min ?? raw, Math.min(p.max ?? raw, raw));
            props[p.key] = clamped;
          } else if (p.type === 'boolean' && typeof raw === 'boolean') {
            props[p.key] = raw;
          } else {
            props[p.key] = p.defaultValue;
          }
        });

        validatedComps.push({
          id,
          type: cType,
          label,
          properties: props,
          position: {
            x: Math.min(640, 140 + (idx % 4) * 155),
            y: idx < 4 ? 170 : 310
          }
        });
      });

      if (validatedComps.length > 0) {
        spec.components = validatedComps;
        if (modelId === 'ohms_law' || modelId === 'rc_circuit') {
          const connectable = validatedComps.filter(c => METADATA_CATALOGUE[c.type].connectable);
          spec.connections = [];
          if (connectable.length >= 2) {
            for (let i = 0; i < connectable.length; i++) {
              const nextIdx = (i + 1) % connectable.length;
              if (connectable.length === 2 && i === 1) break;
              spec.connections.push({
                id: `conn_${i + 1}`,
                from: connectable[i].id,
                to: connectable[nextIdx].id
              });
            }
          }
        } else {
          spec.connections = [];
        }

        spec.controls = [];
        validatedComps.forEach(comp => {
          METADATA_CATALOGUE[comp.type].properties.forEach(p => {
            if (p.type === 'number' && p.editable) {
              spec.controls.push({
                id: `ctrl_${comp.id}_${p.key}`,
                componentId: comp.id,
                property: p.key,
                label: `${comp.label} ${p.label}`,
                min: p.min ?? 0,
                max: p.max ?? 100,
                step: p.step ?? 1,
                unit: p.unit
              });
            }
          });
        });
      }
    }

    return enforceLabQualityHarness(spec).spec;
  }

  const ALLOWED_GEMINI_MODELS = new Set([
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-3.5-flash-lite'
  ]);

  /**
   * Public website CMS / plan / simulation showcase configuration.
   */
  app.get('/api/site-config', (_req, res) => {
    res.json(readSiteConfig());
  });

  /**
   * Admin-only full site, plan, simulation showcase, and login OTP configuration editor.
   */
  app.put('/api/admin/site-config', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (!(await isVerifiedAdminToken(decoded))) {
        return res.status(403).json({ error: 'Verified administrator privileges required.' });
      }
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ error: 'JSON object body is required.' });
      }
      const next = sanitizeSiteConfig({
        ...(req.body as Partial<SiteControlConfig>),
        updatedAtMs: Date.now(),
        updatedBy: decoded?.email || PRIMARY_ADMIN_EMAIL
      });
      writeSiteConfig(next);
      return res.json(next);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Could not save site configuration.' });
    }
  });

  /**
   * One-Time OTP Confirmation (3-minute validity):
   * - For Admin (`vishvanathmokashi@gmail.com`), sends 6-digit OTP from `ailabsimulation.support@gmail.com` to Admin email.
   * - For Users (Sign In or Sign Up), sends 6-digit one-time OTP valid for 3 minutes.
   */
  app.post('/api/auth/send-login-otp', async (req, res) => {
    if (await isManualTestingModeEnabled()) {
      return res.status(503).json({
        error: 'Manual testing mode is enabled. Email OTP delivery is paused.'
      });
    }
    try {
      const rate = checkAuthEmailRateLimit(`otp-send:${getClientIp(req)}`);
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many OTP requests. Retry in ${rate.retryAfterSec}s.`
        });
      }

      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.email) {
        return res.status(401).json({ error: 'Valid Firebase sign-in session required.' });
      }

      const rawPurpose = String((req.body as { purpose?: string })?.purpose || 'login').trim();
      const requestedPurpose: OtpPurpose =
        rawPurpose === 'register' || rawPurpose === 'admin_login' ? rawPurpose : 'login';

      const isAdminAccount = await isVerifiedAdminToken(decoded);
      if (requestedPurpose === 'admin_login' && !isAdminAccount) {
        return res.status(403).json({
          error: `Admin login is restricted strictly to the verified administrator account (${PRIMARY_ADMIN_EMAIL}).`
        });
      }

      const purpose: OtpPurpose = isAdminAccount && requestedPurpose === 'admin_login'
        ? 'admin_login'
        : requestedPurpose;

      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = crypto
        .createHash('sha256')
        .update(`${decoded.uid}:${otp}:${otpSecretSalt}`)
        .digest('hex');

      // Invalidate any prior verified OTP session when issuing a fresh challenge
      otpVerifiedSessions.delete(decoded.uid);
      loginOtpStore.set(decoded.uid, {
        otpHash,
        expiresAtMs: Date.now() + OTP_VALIDITY_MS,
        attempts: 0,
        email: decoded.email,
        purpose
      });

      const siteCfg = readSiteConfig();
      const smtp = getSmtpConfig();
      const senderEmail = getEmailSenderAddress(smtp) || DEFAULT_WEBSITE_GMAIL;
      const recipientEmail = purpose === 'admin_login' ? PRIMARY_ADMIN_EMAIL : decoded.email;
      const purposeLabel =
        purpose === 'admin_login'
          ? 'Admin Panel Security OTP'
          : purpose === 'register'
          ? 'Account Registration OTP'
          : 'Sign-In Confirmation OTP';

      if (hasEmailDeliveryConfigured()) {
        const safeName = escapeHtml(String(decoded.name || recipientEmail.split('@')[0]).slice(0, 120));
        const safeSupport = escapeHtml(siteCfg.supportEmail || senderEmail);
        const safeSender = escapeHtml(senderEmail);
        const safeRecipient = escapeHtml(recipientEmail);
        await sendEmail({
          fromName: siteCfg.siteName,
          replyTo: siteCfg.supportEmail || senderEmail,
          to: recipientEmail,
          subject: `${otp} is your ${siteCfg.siteName} ${purposeLabel} (Valid 3 min)`,
          text:
            `Hello,\n\n` +
            `Your one-time 6-digit ${purposeLabel} is: ${otp}\n` +
            `Sent from AI Simulation Email: ${senderEmail}\n` +
            `To: ${recipientEmail}\n` +
            `Validity: 3 minutes (single-use only).\n\n` +
            `If you did not request this code, ignore this message.\n` +
            `Support: ${siteCfg.supportEmail || senderEmail}`,
          html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;">
            <h2 style="color:${purpose === 'admin_login' ? '#D97706' : '#2563EB'};margin-top:0;">${escapeHtml(purposeLabel)}</h2>
            <p>Hello <strong>${safeName}</strong>,</p>
            <p>Enter this <strong>one-time 6-digit code</strong> to complete your ${purpose === 'admin_login' ? 'Admin Panel login' : purpose === 'register' ? 'registration' : 'sign-in'} on ${escapeHtml(siteCfg.siteName)}:</p>
            <div style="font-size:28px;font-weight:800;letter-spacing:6px;font-family:monospace;color:#0f172a;background:#f8fafc;border:2px solid ${purpose === 'admin_login' ? '#D97706' : '#2563EB'};border-radius:12px;padding:14px;text-align:center;margin:18px 0;">
              ${otp}
            </div>
            <p style="font-size:12px;color:#0f172a;margin:8px 0;"><strong>Valid for 3 minutes (single-use).</strong></p>
            <p style="font-size:11px;color:#64748b;margin:4px 0;">From: ${safeSender} &rarr; To: ${safeRecipient}</p>
            <p style="font-size:12px;color:#64748b;">Support: <a href="mailto:${safeSupport}" style="color:#2563EB;">${safeSupport}</a></p>
          </div>`
        });

        return res.json({
          sent: true,
          delivery: 'smtp',
          email: recipientEmail,
          senderEmail,
          purpose,
          expiresInSec: OTP_VALIDITY_SEC
        });
      }

      if (process.env.NODE_ENV !== 'production') {
        return res.json({
          sent: true,
          delivery: 'dev_preview',
          email: recipientEmail,
          senderEmail,
          purpose,
          expiresInSec: OTP_VALIDITY_SEC,
          devOtpPreview: otp
        });
      }

      return res.status(503).json({
        error: 'Email OTP delivery is not configured. Set a valid EMAIL_FROM and email provider credentials.'
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to send login OTP.' });
    }
  });

  /**
   * One-Time OTP Verification (3-minute window, strictly single-use).
   */
  app.post('/api/auth/verify-login-otp', async (req, res) => {
    try {
      const rate = checkAuthEmailRateLimit(`otp-verify:${getClientIp(req)}`);
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many OTP verification attempts. Retry in ${rate.retryAfterSec}s.`
        });
      }

      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid || !decoded.email) {
        return res.status(401).json({ error: 'Valid Firebase sign-in session required.' });
      }

      const code = String((req.body as { otp?: string })?.otp || '').trim();
      if (!/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Enter a valid 6-digit numeric OTP code.' });
      }

      const entry = loginOtpStore.get(decoded.uid);
      if (!entry) {
        return res.status(404).json({ error: 'No active OTP found. Click Resend OTP to get a new 3-minute code.' });
      }
      if (Date.now() > entry.expiresAtMs) {
        loginOtpStore.delete(decoded.uid);
        return res.status(410).json({ error: 'OTP expired after 3 minutes. Request a new 6-digit code.' });
      }
      if (entry.attempts >= 5) {
        loginOtpStore.delete(decoded.uid);
        return res.status(429).json({ error: 'Too many invalid attempts. Request a new OTP code.' });
      }

      const candidateHash = crypto
        .createHash('sha256')
        .update(`${decoded.uid}:${code}:${otpSecretSalt}`)
        .digest('hex');

      const a = Buffer.from(candidateHash, 'hex');
      const b = Buffer.from(entry.otpHash, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        entry.attempts += 1;
        return res.status(400).json({
          error: `Incorrect OTP code (${Math.max(0, 5 - entry.attempts)} attempts left).`
        });
      }

      // Single-use invalidation: delete OTP immediately after successful verification
      loginOtpStore.delete(decoded.uid);
      const isAdmin = await isVerifiedAdminToken(decoded);
      if (entry.purpose === 'admin_login' && !isAdmin) {
        return res.status(403).json({
          error: `Admin access is restricted to ${PRIMARY_ADMIN_EMAIL}.`
        });
      }

      const now = Date.now();
      const sessionExpiresAtMs = now + OTP_SESSION_TTL_MS;
      otpVerifiedSessions.set(decoded.uid, {
        email: decoded.email,
        purpose: entry.purpose,
        verifiedAtMs: now,
        expiresAtMs: sessionExpiresAtMs
      });

      const signedToken = signOtpSessionCookie(decoded.uid, decoded.email, entry.purpose, sessionExpiresAtMs);
      setOtpSessionCookieHeader(req, res, signedToken, OTP_SESSION_TTL_MS / 1000);

      return res.json({
        verified: true,
        email: decoded.email,
        purpose: entry.purpose,
        isAdmin
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'OTP verification failed.' });
    }
  });

  app.get('/api/auth/otp-status', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid || !decoded.email) {
        return res.status(401).json({ otpVerified: false, error: 'Sign in required.' });
      }

      const inMem = otpVerifiedSessions.get(decoded.uid);
      if (inMem && Date.now() <= inMem.expiresAtMs && inMem.email.toLowerCase() === decoded.email.toLowerCase()) {
        return res.json({
          otpVerified: true,
          purpose: inMem.purpose,
          email: decoded.email,
          isAdmin: await isVerifiedAdminToken(decoded)
        });
      }

      const cookies = parseCookies(req);
      const cookieSession = verifyOtpSessionCookie(cookies[OTP_SESSION_COOKIE], decoded.uid);
      if (cookieSession && cookieSession.email.toLowerCase() === decoded.email.toLowerCase()) {
        otpVerifiedSessions.set(decoded.uid, {
          email: decoded.email,
          purpose: cookieSession.purpose,
          verifiedAtMs: Date.now(),
          expiresAtMs: cookieSession.exp
        });
        return res.json({
          otpVerified: true,
          purpose: cookieSession.purpose,
          email: decoded.email,
          isAdmin: await isVerifiedAdminToken(decoded)
        });
      }

      return res.json({
        otpVerified: false,
        email: decoded.email,
        isAdmin: await isVerifiedAdminToken(decoded)
      });
    } catch (err: any) {
      return res.status(500).json({ otpVerified: false, error: err?.message || 'Could not check OTP status.' });
    }
  });

  app.post('/api/auth/logout-otp', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (decoded?.uid) {
        loginOtpStore.delete(decoded.uid);
        otpVerifiedSessions.delete(decoded.uid);
      }
      setOtpSessionCookieHeader(req, res, '', 0);
      return res.json({ cleared: true });
    } catch (err: any) {
      setOtpSessionCookieHeader(req, res, '', 0);
      return res.status(500).json({ error: err?.message || 'Failed to clear OTP session.' });
    }
  });

  /**
   * Free Trial Status & Activation (2-Day Free Trial default, configurable in Admin).
   */
  app.get('/api/trial/status', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({ error: 'Sign in required.' });
      }
      const siteCfg = readSiteConfig();
      const trials = readUserTrials();
      return res.json(buildTrialStatus(trials[decoded.uid], siteCfg));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Could not load trial status.' });
    }
  });

  app.post('/api/trial/activate', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid || !decoded.email || !decoded.email_verified) {
        return res.status(401).json({ error: 'Verified email account required to start Free Trial.' });
      }

      const siteCfg = readSiteConfig();
      if (!siteCfg.freeTrialEnabled) {
        return res.status(403).json({ error: 'Free Trial is currently paused by the administrator.' });
      }

      const trials = readUserTrials();
      if (trials[decoded.uid]) {
        return res.status(409).json({
          error: 'Free Trial has already been used on this account.',
          trial: buildTrialStatus(trials[decoded.uid], siteCfg)
        });
      }

      const nowMs = Date.now();
      const days = Math.max(1, siteCfg.freeTrialDays || 2);
      const entry: StoredTrialEntry = {
        uid: decoded.uid,
        email: decoded.email,
        activatedAtMs: nowMs,
        expiresAtMs: nowMs + days * 24 * 60 * 60 * 1000,
        trialDays: days,
        dailyAiLimit: siteCfg.freeTrialDailyAiLimit || 25
      };
      trials[decoded.uid] = entry;
      writeUserTrials(trials);

      return res.json({
        activated: true,
        trial: buildTrialStatus(entry, siteCfg)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Could not activate Free Trial.' });
    }
  });

  /**
   * Per-user AI simulation + AI Assistant edit daily usage status.
   */
  app.get('/api/usage/status', async (req, res) => {
    try {
      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({ error: 'Sign in required.' });
      }
      return res.json({
        uid: decoded.uid,
        dateKey: new Date().toISOString().slice(0, 10),
        usedToday: getServerUserDailyAiCount(decoded.uid)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Could not load AI usage.' });
    }
  });

  /**
   * Public read-only server capability & secret slot status (never leaks secret values).
   */
  app.get('/api/system-status', async (_req, res) => {
    const smtp = getSmtpConfig();
    const senderEmail = getEmailSenderAddress(smtp);
    const firebaseCfg = loadFirebaseAppletConfig();

    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      manualTestingMode: await isManualTestingModeEnabled(),
      smtpConfigured: hasEmailDeliveryConfigured(),
      smtpHost: smtp.host,
      smtpPort: smtp.port,
      websiteGmailMasked: senderEmail ? maskEmail(senderEmail) : null,
      supportEmail: senderEmail,
      adminEmail: smtp.adminEmail,
      firebaseProjectId: firebaseCfg?.projectId || null,
      firebaseAdminReady: Boolean(getFirebaseAdminAuth()),
      serverTimeMs: Date.now(),
      availableModels: Array.from(ALLOWED_GEMINI_MODELS),
      secretSlots: [
        {
          envVar: 'GEMINI_API_KEY',
          label: 'Gemini AI Lab Engine',
          usedFor: 'Experiment synthesis, adaptive STEM equations & Lab Guide Q&A',
          configured: Boolean(process.env.GEMINI_API_KEY)
        },
        {
          envVar: 'BREVO_API_KEY / EMAIL_FROM',
          label: 'Free-Tier Email Delivery (Brevo API or SMTP)',
          usedFor: `Sends OTP and account notifications from ${senderEmail || 'a configured sender address'}`,
          configured: hasEmailDeliveryConfigured()
        },
        {
          envVar: 'ADMIN_NOTIFY_EMAIL',
          label: 'Administrator Alert Recipient',
          usedFor: `Primary admin alerts (${maskEmail(smtp.adminEmail)})`,
          configured: Boolean(smtp.adminEmail)
        }
      ]
    });
  });

  /**
   * Automatic email alert when a verified Gmail/Email user signs in.
   * Requires Firebase ID Token; uses Brevo HTTPS delivery or configured SMTP credentials.
   */
  app.post('/api/notify-signin', async (req, res) => {
    if (await isManualTestingModeEnabled()) {
      return res.status(503).json({ error: 'Manual testing mode is enabled. Email notifications are paused.' });
    }
    try {
      const rate = checkAuthEmailRateLimit(`signin:${getClientIp(req)}`);
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many sign-in alert requests. Retry in ${rate.retryAfterSec}s.`
        });
      }

      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.email || !decoded.email_verified) {
        return res.status(401).json({ error: 'Valid verified Firebase sign-in token required.' });
      }

      const smtp = getSmtpConfig();
      const senderEmail = getEmailSenderAddress(smtp);
      const lastSentAt = recentSignInNoticeByUid.get(decoded.uid) || 0;
      if (Date.now() - lastSentAt < 120_000) {
        return res.json({
          sent: false,
          deduplicated: true,
          configured: hasEmailDeliveryConfigured(),
          supportEmail: senderEmail
        });
      }

      if (!hasEmailDeliveryConfigured() || !senderEmail) {
        return res.json({
          sent: false,
          configured: false,
          supportEmail: senderEmail,
          message: 'Configure BREVO_API_KEY and EMAIL_FROM, or SMTP_USER and SMTP_PASS, to enable email alerts.'
        });
      }

      const isGmailUser = decoded.email.toLowerCase().endsWith('@gmail.com');
      const rawName = String(decoded.name || decoded.email.split('@')[0]).slice(0, 120);
      const safeName = escapeHtml(rawName);
      const safeEmail = escapeHtml(decoded.email);
      const safeSupport = escapeHtml(senderEmail);

      // 1. Automatic welcome/login alert to signed-in Gmail/Email user
      await sendEmail({
        fromName: 'AI Lab Builder',
        replyTo: senderEmail,
        to: decoded.email,
        subject: 'Welcome to AI Lab Builder — Interactive STEM Studio',
        text: `Hello ${rawName},\n\nYou signed in to AI Lab Builder successfully with ${decoded.email}.\nYour saved experiments and simulations are synced to your account.\n\nNeed help? Reply to ${senderEmail}.\n\nHappy experimenting!`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#2563EB;margin-top:0;">Welcome to AI Lab Builder</h2>
          <p>Hello <strong>${safeName}</strong>,</p>
          <p>You signed in successfully using <strong>${safeEmail}</strong>${isGmailUser ? ' (Gmail)' : ''}.</p>
          <p>Your science experiments, simulation curves, and lab reports are now synced to the cloud.</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
          <p style="font-size:12px;color:#64748b;margin:0;">Questions or support? Contact us at <a href="mailto:${safeSupport}" style="color:#2563EB;">${safeSupport}</a>.</p>
        </div>`
      });

      // 2. Notify website admin of new/returning sign-in
      if (smtp.adminEmail && smtp.adminEmail.toLowerCase() !== decoded.email.toLowerCase()) {
        await sendEmail({
          fromName: 'AI Lab Builder Alerts',
          replyTo: decoded.email,
          to: smtp.adminEmail,
          subject: `New User Sign-In: ${decoded.email}`,
          text: `User ${rawName} (${decoded.email}) signed in at ${new Date().toISOString()} via ${decoded.firebase?.sign_in_provider || 'firebase'}.`
        });
      }

      recentSignInNoticeByUid.set(decoded.uid, Date.now());
      return res.json({ sent: true, configured: true, supportEmail: senderEmail });
    } catch (err: any) {
      console.error('Sign-in email alert error:', err);
      return res.status(500).json({ error: err?.message || 'Failed to send sign-in notification.' });
    }
  });

  /**
   * Admin-issued subscription grant confirmation email notification.
   */
  app.post('/api/subscription/notify', async (req, res) => {
    try {
      const rate = checkAuthEmailRateLimit(`sub-notify:${getClientIp(req)}`);
      if (!rate.allowed) {
        return res.status(429).json({ error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` });
      }

      const decoded = await verifyBearerUser(req);
      const isAdmin = await isVerifiedAdminToken(decoded);
      if (!isAdmin || !decoded?.email) {
        return res.status(403).json({ error: 'Verified administrator privileges required.' });
      }

      const { recipientEmail, recipientName, plan, expiresAtMs, source, amountInr, referenceId } = req.body as {
        recipientEmail?: string;
        recipientName?: string;
        plan?: string;
        expiresAtMs?: number;
        source?: 'grant' | 'manual_payment';
        amountInr?: number;
        referenceId?: string;
      };

      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
        return res.status(400).json({ error: 'Valid recipient email is required.' });
      }

      const smtp = getSmtpConfig();
      const senderEmail = getEmailSenderAddress(smtp);
      if (!hasEmailDeliveryConfigured() || !senderEmail) {
        return res.json({
          sent: false,
          configured: false,
          message: 'Email delivery is not configured; subscription was saved without email.'
        });
      }

      const cleanRecipient = recipientEmail.trim().slice(0, 254);
      const safeRecipient = escapeHtml(cleanRecipient);
      const rawName = String(recipientName || cleanRecipient.split('@')[0]).slice(0, 120);
      const safeName = escapeHtml(rawName);
      const safePlanLabel = plan === 'pro_monthly' ? 'Pro Lab Monthly' : 'Free Student Lab';
      const expiryLabel =
        expiresAtMs && expiresAtMs > 0 ? new Date(expiresAtMs).toUTCString() : 'No fixed expiration';
      const refLine = referenceId ? `Reference: ${String(referenceId).slice(0, 64)}` : '';
      const amountLine =
        source === 'manual_payment' && typeof amountInr === 'number'
          ? `Recorded Payment: ₹${Math.round(amountInr)} INR`
          : 'Issued by Administrator';

      await sendEmail({
        fromName: 'AI Lab Builder',
        replyTo: senderEmail,
        to: cleanRecipient,
        subject: `AI Lab Builder — ${safePlanLabel} Subscription Updated`,
        text: `Hello ${rawName},\n\nYour AI Lab Builder account (${cleanRecipient}) has been updated to ${safePlanLabel}.\n${amountLine}\n${refLine ? `${refLine}\n` : ''}Valid until: ${expiryLabel}\n\nSupport: ${senderEmail}`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#2563EB;margin-top:0;">Subscription Activated: ${escapeHtml(safePlanLabel)}</h2>
          <p>Hello <strong>${safeName}</strong>,</p>
          <p>Your account (<strong>${safeRecipient}</strong>) now has <strong>${escapeHtml(safePlanLabel)}</strong> access.</p>
          <p style="font-size:13px;color:#334155;">${escapeHtml(amountLine)}${refLine ? ` · ${escapeHtml(refLine)}` : ''}<br/>Valid until: <strong>${escapeHtml(expiryLabel)}</strong></p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
          <p style="font-size:12px;color:#64748b;margin:0;">Need help? Reply to <a href="mailto:${escapeHtml(senderEmail)}" style="color:#2563EB;">${escapeHtml(senderEmail)}</a>.</p>
        </div>`
      });

      return res.json({ sent: true, configured: true, to: cleanRecipient });
    } catch (err: any) {
      console.error('Subscription notification email error:', err);
      return res.status(500).json({ error: err?.message || 'Failed to send subscription email.' });
    }
  });

  /**
   * Admin-only test email route for the configured mail provider.
   */
  app.post('/api/admin/test-email', async (req, res) => {
    if (await isManualTestingModeEnabled()) {
      return res.status(503).json({ error: 'Manual testing mode is enabled. Email testing is paused.' });
    }
    try {
      const rate = checkAuthEmailRateLimit(`admin-email:${getClientIp(req)}`);
      if (!rate.allowed) {
        return res.status(429).json({ error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` });
      }

      const decoded = await verifyBearerUser(req);
      const isAdmin = await isVerifiedAdminToken(decoded);
      if (!isAdmin || !decoded?.email) {
        return res.status(403).json({ error: 'Verified administrator privileges required.' });
      }

      const smtp = getSmtpConfig();
      const senderEmail = getEmailSenderAddress(smtp);
      if (!hasEmailDeliveryConfigured() || !senderEmail) {
        return res.status(503).json({
          error: 'Configure BREVO_API_KEY and EMAIL_FROM, or SMTP_USER and SMTP_PASS, to test email delivery.'
        });
      }

      await sendEmail({
        fromName: 'AI Lab Builder',
        replyTo: senderEmail,
        to: smtp.adminEmail,
        subject: 'AI Lab Builder — Gmail Notification Test Successful',
        text: `Test email sent from ${senderEmail} to ${smtp.adminEmail} by ${decoded.email} at ${new Date().toISOString()}.`
      });

      return res.json({ sent: true, verified: true, from: senderEmail, to: smtp.adminEmail });
    } catch (err: any) {
      console.error('Admin test email error:', err);
      return res.status(500).json({ error: err?.message || 'Test email delivery failed.' });
    }
  });

  /**
   * Context-Aware Command & All-Domain Experiment Generator Pipeline
   */
  app.post('/api/lab-command', async (req, res) => {
    if (await isManualTestingModeEnabled()) {
      return res.status(503).json({
        error: 'Manual testing mode is enabled. Gemini AI generation is paused.'
      });
    }
    try {
      const decoded = hasBearerHeader(req) ? await verifyBearerUser(req) : null;
      if (hasBearerHeader(req) && !decoded) {
        return res.status(401).json({ error: 'Invalid or expired authentication token.' });
      }
      if (!decoded || !decoded.uid) {
        return res.status(401).json({
          error: 'Please Sign In or Sign Up first to unlock 10 free AI simulations & AI Assistant edits.'
        });
      }

      const rateKey = decoded?.uid ? `lab:uid:${decoded.uid}` : `lab:ip:${getClientIp(req)}`;
      const rate = checkAiRateLimit(rateKey);
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Rate limit reached. Please wait ${rate.retryAfterSec}s before sending more AI lab commands.`
        });
      }

      const rawBody = req.body && typeof req.body === 'object' ? (req.body as {
        labSpec?: LabSpec;
        message?: string;
        selectedComponentId?: string | null;
        forcedTargetId?: string;
        confirmedPatch?: PatchOperation;
        modeHint?: 'auto' | 'create';
        preferredModel?: string;
        preferredLanguage?: string;
      }) : {};
      const {
        labSpec,
        message,
        selectedComponentId,
        forcedTargetId,
        confirmedPatch,
        modeHint,
        preferredModel,
        preferredLanguage
      } = rawBody;

      if (confirmedPatch && labSpec) {
        if (!Array.isArray(labSpec.components) || !Array.isArray(labSpec.connections) || !Array.isArray(labSpec.controls)) {
          return res.status(400).json({ error: 'Invalid labSpec payload.' });
        }
        const validation = validatePatch(confirmedPatch, labSpec);
        const now = Date.now();
        if (!validation.valid) {
          const rejectedAudit: AuditRecord = {
            operationId: confirmedPatch.operationId,
            timestamp: now,
            operation: confirmedPatch.operation,
            targetId: confirmedPatch.targetId,
            summary: `Rejected ${confirmedPatch.operation}`,
            baseVersion: confirmedPatch.baseVersion,
            resultingVersion: labSpec.version,
            status: 'rejected',
            reason: validation.errors.join(' ')
          };
          return res.status(400).json({
            status: 'rejected',
            errors: validation.errors,
            auditRecord: rejectedAudit,
            assistantMessage: `Patch rejected: ${validation.errors.join(' ')}`
          });
        }

        const outcome = applyValidatedPatch(labSpec, validation.normalizedPatch);
        const harmonizedSpec = enforceLabQualityHarness(outcome.spec).spec;
        const acceptedAudit: AuditRecord = {
          operationId: confirmedPatch.operationId,
          timestamp: now,
          operation: confirmedPatch.operation,
          targetId: confirmedPatch.targetId,
          summary: outcome.summary,
          oldValue: outcome.oldValue,
          newValue: outcome.newValue,
          baseVersion: labSpec.version,
          resultingVersion: harmonizedSpec.version,
          status: 'accepted'
        };

        return res.json({
          status: 'applied',
          labSpec: harmonizedSpec,
          auditRecord: acceptedAudit,
          preservedItems: outcome.preservedItems,
          assistantMessage: `${outcome.summary} Preserved: ${outcome.preservedItems.join(', ') || 'all other settings'}. Dependent outputs recalculated.`
        });
      }

      if (!message || !message.trim()) {
        return res.status(400).json({ error: 'Command message is required.' });
      }
      if (message.trim().length > 2000) {
        return res.status(400).json({ error: 'Command message exceeds maximum length (2000 characters).' });
      }

      const aiClient = getAiClient();
      if (!aiClient) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server. Set it in .env (local) or your hosting environment variables.'
        });
      }

      const quota = await reserveDailyAiQuota(decoded.uid);
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Your daily AI limit (${quota.dailyLimit}) has been reached. Try again tomorrow.`,
          usedToday: quota.usedToday,
          dailyLimit: quota.dailyLimit
        });
      }

      const contextSummary = labSpec
        ? {
            labId: labSpec.labId,
            version: labSpec.version,
            labName: labSpec.labName,
            domain: labSpec.domain,
            modelId: labSpec.simulation.modelId,
            selectedComponentId: selectedComponentId || null,
            components: labSpec.components.map(c => ({
              id: c.id,
              type: c.type,
              label: c.label,
              properties: c.properties,
              position: c.position
            })),
            connections: labSpec.connections,
            outputs: labSpec.outputs
          }
        : null;

      const siteCfg = readSiteConfig();
      const targetLang = getLanguageOption(preferredLanguage || siteCfg.defaultLanguage);

      const systemPrompt = `You are the AI Intent & Experiment Synthesis module of AI Lab Builder.
Your ONLY job is to classify the user's request and propose a constrained structured JSON operation.
NEVER write executable JavaScript or HTML.
LANGUAGE INSTRUCTION: Write all natural-language explanations ("answer", "createTitle", "createAim", "createTheory", "createProcedure", "createResult", "createVivaQuestions", output/graph labels) in ${targetLang.name} (${targetLang.nativeName}). Keep JSON keys, enum values, component IDs, and standard scientific symbols (V, A, Ω, Hz, pH, K, atm, m/s²) accurate.
Allowed intents:
- QUESTION: User asks a science question or explanation. Do not propose changes.
- CREATE_LAB: User asks to create/generate any science experiment (or modeHint is "create").
  Select createModelId from:
  - ohms_law, rc_circuit, pendulum, spring_mass, projectile, ideal_gas, acid_base_titration, optics_refraction, wave_motion
  - OR universal_stem for ANY other scientific experiment (calorimetry, Beer-Lambert law, Faraday induction, lens equation, Doppler shift, radioactive decay, buoyancy, osmosis, enzyme rate, Newton cooling, etc.)!
  When picking universal_stem, choose universalVisualStyle carefully for studio-grade SVG animations and color shapes:
  - beaker (chemistry/biology/solutions/titration/osmosis)
  - thermal (heat/calorimetry/gas/cooling/thermodynamics)
  - optics (light/prism/lenses/refraction/Beer-Lambert)
  - wave (waves/acoustics/Doppler/interference/oscillation)
  - mechanics (kinematics/forces/buoyancy/pulleys/torque)
  - circuit (electromagnetism/induction/electric fields/circuits)
  Provide universalCurveMode, universalParams (2-4 adjustable numeric sliders with clear units), universalOutputs (1-3 formulas using mode: product/ratio/power/exponential_decay/sum), createTitle, createAim, createTheory, createProcedure, createResult, createVivaQuestions (3-4 questions), graphXLabel, graphYLabel.
- UPDATE_COMPONENT: Modify one property of an existing component in the active LabSpec (for universal_stem param_node, property is "value").
- ADD_COMPONENT: Add one supported component.
- REMOVE_COMPONENT: Remove an existing component.
- MOVE_COMPONENT: Move an existing component.
- CONNECT / DISCONNECT: Wire or unwire two connectable electrical components.`;

      const selectedModel =
        preferredModel && ALLOWED_GEMINI_MODELS.has(preferredModel)
          ? preferredModel
          : 'gemini-4-hydrogen';

      let aiResponse;
      try {
        aiResponse = await aiClient.models.generateContent({
          model: selectedModel,
          contents: `Mode hint: ${modeHint || 'auto'}
Active LabSpec Context: ${JSON.stringify(contextSummary)}
User Message: "${message.trim()}"`,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: aiIntentSchema
          }
        });
      } finally {
        quota.release();
      }

      const proposal = parseGeminiJson<any>(aiResponse.text);
      const intent = String(proposal.intent || 'QUESTION').toUpperCase();
      incrementServerUserDailyAiCount(decoded.uid);

      if (intent === 'QUESTION' && modeHint !== 'create') {
        return res.json({
          status: 'answer',
          assistantMessage:
            proposal.answer ||
            'I reviewed the active laboratory setup. Please specify what concept or parameter you would like explained.'
        });
      }

      if (intent === 'CREATE_LAB' || !labSpec || modeHint === 'create') {
        const newSpec = buildValidatedLabSpecFromProposal(proposal, message.trim());
        const auditRecord: AuditRecord = {
          operationId: `op_${Date.now().toString(36)}`,
          timestamp: Date.now(),
          operation: 'CREATE_LAB',
          summary: `Created LabSpec "${newSpec.labName}" (${newSpec.simulation.modelId})`,
          baseVersion: 0,
          resultingVersion: 1,
          status: 'accepted'
        };
        return res.json({
          status: 'created',
          labSpec: newSpec,
          auditRecord,
          assistantMessage: `Initialized "${newSpec.labName}" (LabSpec v1) with ${newSpec.components.length} interactive components.`
        });
      }

      const opId = `op_${Date.now().toString(36)}`;

      if (intent === 'ADD_COMPONENT') {
        const compType = proposal.componentType as ComponentType;
        const patch: PatchOperation = {
          operationId: opId,
          baseVersion: labSpec.version,
          operation: 'ADD_COMPONENT',
          updates: {
            component: {
              type: compType,
              label: proposal.newLabel || undefined,
              properties: {
                ...(typeof proposal.numericValue === 'number' && proposal.property
                  ? { [proposal.property]: proposal.numericValue }
                  : {}),
                ...(typeof proposal.booleanValue === 'boolean' && proposal.property
                  ? { [proposal.property]: proposal.booleanValue }
                  : {})
              }
            }
          }
        };

        const validation = validatePatch(patch, labSpec);
        if (!validation.valid) {
          return res.json({
            status: 'rejected',
            errors: validation.errors,
            auditRecord: {
              operationId: opId,
              timestamp: Date.now(),
              operation: 'ADD_COMPONENT',
              summary: `Rejected adding ${compType}`,
              baseVersion: labSpec.version,
              resultingVersion: labSpec.version,
              status: 'rejected',
              reason: validation.errors.join(' ')
            } satisfies AuditRecord,
            assistantMessage: `Cannot add component: ${validation.errors.join(' ')}`
          });
        }

        const outcome = applyValidatedPatch(labSpec, validation.normalizedPatch);
        const harmonizedSpec = enforceLabQualityHarness(outcome.spec).spec;
        const auditRecord: AuditRecord = {
          operationId: opId,
          timestamp: Date.now(),
          operation: 'ADD_COMPONENT',
          summary: outcome.summary,
          oldValue: outcome.oldValue,
          newValue: outcome.newValue,
          baseVersion: labSpec.version,
          resultingVersion: harmonizedSpec.version,
          status: 'accepted'
        };

        return res.json({
          status: 'applied',
          labSpec: harmonizedSpec,
          auditRecord,
          preservedItems: outcome.preservedItems,
          assistantMessage: `${outcome.summary} Unrelated equipment (${outcome.preservedItems.join(', ')}) preserved.`
        });
      }

      if (intent === 'CONNECT' || intent === 'DISCONNECT') {
        const resA = resolveTargetComponent(labSpec, proposal.targetQuery, selectedComponentId);
        const resB = resolveTargetComponent(labSpec, proposal.secondTargetQuery);
        if (resA.status !== 'resolved' || resB.status !== 'resolved') {
          return res.json({
            status: 'not_found',
            assistantMessage:
              resA.reason || resB.reason || 'Could not uniquely identify both components to connect/disconnect.'
          });
        }

        const patch: PatchOperation = {
          operationId: opId,
          baseVersion: labSpec.version,
          operation: intent,
          updates: {
            connection: { from: resA.component!.id, to: resB.component!.id }
          }
        };

        const validation = validatePatch(patch, labSpec);
        if (!validation.valid) {
          return res.json({
            status: 'rejected',
            errors: validation.errors,
            auditRecord: {
              operationId: opId,
              timestamp: Date.now(),
              operation: intent,
              summary: `Rejected ${intent}`,
              baseVersion: labSpec.version,
              resultingVersion: labSpec.version,
              status: 'rejected',
              reason: validation.errors.join(' ')
            } satisfies AuditRecord,
            assistantMessage: `Operation rejected: ${validation.errors.join(' ')}`
          });
        }

        if (validation.isDestructive) {
          return res.json({
            status: 'confirmation_required',
            pendingPatch: validation.normalizedPatch,
            dependencies: validation.dependencies,
            assistantMessage: `Confirm disconnecting ${resA.component!.label} from ${resB.component!.label}? Disconnecting will open the circuit path.`
          });
        }

        const outcome = applyValidatedPatch(labSpec, validation.normalizedPatch);
        const harmonizedSpec = enforceLabQualityHarness(outcome.spec).spec;
        const auditRecord: AuditRecord = {
          operationId: opId,
          timestamp: Date.now(),
          operation: intent,
          summary: outcome.summary,
          oldValue: outcome.oldValue,
          newValue: outcome.newValue,
          baseVersion: labSpec.version,
          resultingVersion: harmonizedSpec.version,
          status: 'accepted'
        };
        return res.json({
          status: 'applied',
          labSpec: harmonizedSpec,
          auditRecord,
          preservedItems: outcome.preservedItems,
          assistantMessage: `${outcome.summary} Dependent simulation outputs recalculated.`
        });
      }

      const targetRes = resolveTargetComponent(
        labSpec,
        proposal.targetQuery,
        forcedTargetId || selectedComponentId
      );

      if (targetRes.status === 'ambiguous') {
        return res.json({
          status: 'ambiguous',
          candidates: targetRes.candidates,
          originalMessage: message.trim(),
          assistantMessage:
            targetRes.reason || 'Multiple components matched. Please choose the exact component.'
        });
      }

      if (targetRes.status === 'not_found' || !targetRes.component) {
        return res.json({
          status: 'not_found',
          assistantMessage:
            targetRes.reason || 'Could not identify the target equipment in the active laboratory.'
        });
      }

      const target = targetRes.component;
      let patch: PatchOperation;

      if (intent === 'REMOVE_COMPONENT') {
        patch = {
          operationId: opId,
          baseVersion: labSpec.version,
          operation: 'REMOVE_COMPONENT',
          targetId: target.id
        };
      } else if (intent === 'MOVE_COMPONENT') {
        let nextX = target.position.x;
        let nextY = target.position.y;
        const dir = String(proposal.moveDirection || '').toLowerCase();
        if (dir === 'left') nextX -= 90;
        else if (dir === 'right') nextX += 90;
        else if (dir === 'up') nextY -= 70;
        else if (dir === 'down') nextY += 70;
        if (typeof proposal.positionX === 'number') nextX = proposal.positionX;
        if (typeof proposal.positionY === 'number') nextY = proposal.positionY;

        patch = {
          operationId: opId,
          baseVersion: labSpec.version,
          operation: 'MOVE_COMPONENT',
          targetId: target.id,
          updates: { position: { x: nextX, y: nextY } }
        };
      } else {
        let propKey = proposal.property;
        if (!propKey) {
          const editableProps = METADATA_CATALOGUE[target.type].properties.filter(p => p.editable);
          if (editableProps.length === 1) propKey = editableProps[0].key;
        }
        const propVal =
          typeof proposal.booleanValue === 'boolean'
            ? proposal.booleanValue
            : proposal.numericValue;

        if (!propKey || propVal === undefined) {
          return res.json({
            status: 'rejected',
            assistantMessage: `Clarification needed: specify which property and value on ${target.label} should be updated.`
          });
        }

        patch = {
          operationId: opId,
          baseVersion: labSpec.version,
          operation: 'UPDATE_COMPONENT',
          targetId: target.id,
          updates: {
            properties: { [propKey]: propVal },
            ...(proposal.unit ? { unitOverrides: { [propKey]: proposal.unit } } : {})
          }
        };
      }

      const validation = validatePatch(patch, labSpec);
      if (!validation.valid) {
        return res.json({
          status: 'rejected',
          errors: validation.errors,
          auditRecord: {
            operationId: opId,
            timestamp: Date.now(),
            operation: patch.operation,
            targetId: target.id,
            summary: `Rejected ${patch.operation} on ${target.label}`,
            baseVersion: labSpec.version,
            resultingVersion: labSpec.version,
            status: 'rejected',
            reason: validation.errors.join(' ')
          } satisfies AuditRecord,
          assistantMessage: `Validation rejected this update: ${validation.errors.join(' ')}`
        });
      }

      if (validation.isDestructive) {
        return res.json({
          status: 'confirmation_required',
          pendingPatch: validation.normalizedPatch,
          dependencies: validation.dependencies,
          assistantMessage: `Confirm removing ${target.label} (${target.id})? ${validation.dependencies?.join(' ') || ''}`
        });
      }

      const outcome = applyValidatedPatch(labSpec, validation.normalizedPatch);
      const harmonizedSpec = enforceLabQualityHarness(outcome.spec).spec;
      const auditRecord: AuditRecord = {
        operationId: opId,
        timestamp: Date.now(),
        operation: patch.operation,
        targetId: target.id,
        summary: outcome.summary,
        oldValue: outcome.oldValue,
        newValue: outcome.newValue,
        baseVersion: labSpec.version,
        resultingVersion: harmonizedSpec.version,
        status: 'accepted'
      };

      const outputsText = harmonizedSpec.outputs
        .slice(0, 2)
        .map(o => `${o.label}: ${o.value} ${o.unit}`)
        .join(' · ');

      return res.json({
        status: 'applied',
        labSpec: harmonizedSpec,
        auditRecord,
        preservedItems: outcome.preservedItems,
        assistantMessage: `${outcome.summary} Preserved: ${outcome.preservedItems.join(', ') || 'all unrelated settings'}. Recalculated: ${outputsText}.`
      });
    } catch (error: any) {
      console.error('Lab command error:', error);
      res.status(500).json({
        error: error?.message || 'Failed to process laboratory command.'
      });
    }
  });

  const labTranslationCache = new Map<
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
  >();

  /**
   * Translates a lab's explanation fields (Title, Aim, Theory, Procedure, Result, Viva Questions)
   * into the user's or admin's selected language while preserving all simulation state.
   */
  app.post('/api/lab-translate', async (req, res) => {
    if (await isManualTestingModeEnabled()) {
      return res.status(503).json({
        error: 'Manual testing mode is enabled. Gemini AI translation is paused.'
      });
    }
    try {
      const decoded = await verifyBearerUser(req);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({
          error: 'Valid authentication token is required to translate lab explanations.'
        });
      }
      if (!decoded.email_verified) {
        return res.status(403).json({
          error: 'Please verify your email address before translating lab explanations.'
        });
      }

      const rate = checkAiRateLimit(`translate:uid:${decoded.uid}`);
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Rate limit reached. Please wait ${rate.retryAfterSec}s before requesting more translations.`
        });
      }

      const { labSpec, targetLanguage } =
        req.body && typeof req.body === 'object'
          ? (req.body as { labSpec?: LabSpec; targetLanguage?: string })
          : {};
      if (!labSpec || !targetLanguage) {
        return res.status(400).json({ error: 'labSpec and targetLanguage are required.' });
      }

      const lang = getLanguageOption(targetLanguage);
      const cacheKey = `${labSpec.labId}:${labSpec.version}:${lang.code}`;
      const cached = labTranslationCache.get(cacheKey);
      if (cached) {
        return res.json({ language: lang.code, translated: cached, cached: true });
      }

      const aiClient = getAiClient();
      if (!aiClient) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is required on the server to translate lab explanations.'
        });
      }

      const quota = await reserveDailyAiQuota(decoded.uid);
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Your daily AI limit (${quota.dailyLimit}) has been reached. Try again tomorrow.`,
          usedToday: quota.usedToday,
          dailyLimit: quota.dailyLimit
        });
      }

      const translationSchema = {
        type: Type.OBJECT,
        properties: {
          labName: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          aim: { type: Type.STRING },
          theory: { type: Type.STRING },
          procedure: { type: Type.STRING },
          result: { type: Type.STRING },
          vivaQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ['labName', 'subtitle', 'aim', 'theory', 'procedure', 'result', 'vivaQuestions']
      };

      let aiResponse;
      try {
        aiResponse = await aiClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Translate this STEM laboratory explanation accurately into ${lang.name} (${lang.nativeName}). Keep mathematical equations, chemical formulas (H2O, NaOH, PV=nRT), and SI units accurate:
${JSON.stringify({
  labName: labSpec.labName,
  subtitle: labSpec.subtitle || '',
  aim: labSpec.aim,
  theory: labSpec.theory,
  procedure: labSpec.procedure,
  result: labSpec.result,
  vivaQuestions: labSpec.vivaQuestions
})}`,
          config: {
            systemInstruction: `You are a scientific STEM translator. Output ONLY valid JSON in ${lang.name} (${lang.nativeName}).`,
            responseMimeType: 'application/json',
            responseSchema: translationSchema
          }
        });
      } finally {
        quota.release();
      }

      const translated = parseGeminiJson<any>(aiResponse.text);
      if (translated && translated.aim && translated.theory) {
        incrementServerUserDailyAiCount(decoded.uid);
        labTranslationCache.set(cacheKey, translated);
        return res.json({ language: lang.code, translated, cached: false });
      }
      return res.status(502).json({ error: 'Could not translate lab explanation cleanly.' });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Translation failed.' });
    }
  });

  /**
   * Generates a clean, secret-free single-file ZIP backup of all project source files.
   */
  app.get('/api/project/download-zip', async (_req, res) => {
    try {
      const root = process.cwd();
      const excludeDirs = new Set([
        'node_modules',
        'dist',
        '.git',
        '.antigravity',
        '.aistudio',
        '.vscode',
        '.firebase',
        'data',
        'coverage',
        '.agents'
      ]);
      const excludeFilePatterns = [
        /^\.env(\..*)?$/i,
        /^firebase-applet-config\.json$/i,
        /service-account.*\.json$/i,
        /firebase-adminsdk.*\.json$/i,
        /credentials.*\.json$/i,
        /\.(pem|key|p12|pfx|jks)$/i,
        /\.log$/i,
        /\.zip$/i,
        /^(Thumbs\.db|\.DS_Store)$/i
      ];

      const shouldIncludeFile = (relPosix: string) => {
        const base = path.posix.basename(relPosix);
        if (base === '.env.example' || base === 'firebase-applet-config.example.json') return true;
        if (relPosix === 'assets/.aistudio/.gitignore') return false;
        return !excludeFilePatterns.some(re => re.test(base));
      };

      const zip = new JSZip();
      const walkProject = (dir: string, relPrefix = '') => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            if (excludeDirs.has(entry.name) || entry.name === '.aistudio') continue;
            walkProject(
              path.join(dir, entry.name),
              relPrefix ? `${relPrefix}/${entry.name}` : entry.name
            );
          } else if (entry.isFile()) {
            const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
            if (!shouldIncludeFile(relPosix)) continue;
            zip.file(relPosix, fs.readFileSync(path.join(dir, entry.name)));
          }
        }
      };

      walkProject(root);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 }
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="AI-Lab-Builder-Project.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      return res.send(buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Could not package project ZIP.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
