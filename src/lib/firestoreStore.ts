import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  AccessKeyRecord,
  AccessKeyScopeUse,
  AiModelChoice,
  PaymentRecord,
  PlatformConfigRecord,
  PracticalRecord,
  SubscriptionGrantRecord,
  SubscriptionPlan,
  UserProfileRecord,
  UserRole
} from '../types';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfigRecord = {
  id: 'global',
  createLabModel: 'gemini-4-hydrogen',
  tutorModel: 'gemini-4-hydrogen',
  freeDailyAiLimit: 10,
  proDailyAiLimit: 100,
  allowFreeAiCreate: true,
  maintenanceMode: false,
  manualTestingMode: false,
  announcementText: '',
  updatedBy: ''
};

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isUserProActive(profile?: UserProfileRecord | null): boolean {
  if (!profile) return false;
  if (profile.plan !== 'pro_monthly' || profile.planStatus !== 'active') return false;
  return profile.planExpiresAtMs === 0 || profile.planExpiresAtMs > Date.now();
}

export function isUserPlanExpired(profile?: UserProfileRecord | null): boolean {
  if (!profile) return false;
  return (
    profile.plan === 'pro_monthly' &&
    (profile.planStatus === 'expired' ||
      (profile.planExpiresAtMs > 0 && profile.planExpiresAtMs <= Date.now()))
  );
}

export function isVerifiedAdminUser(
  user: User | null,
  profile?: UserProfileRecord | null
): boolean {
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase()) return true;
  return profile?.role === 'admin';
}

export function isPrimaryAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export async function loadPlatformConfig(): Promise<PlatformConfigRecord> {
  const path = 'platform_config/global';
  try {
    const snap = await getDoc(doc(db, 'platform_config', 'global'));
    if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
    return { ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as Partial<PlatformConfigRecord>) };
  } catch {
    return DEFAULT_PLATFORM_CONFIG;
  }
}

export async function savePlatformConfig(
  adminUser: User,
  config: Omit<PlatformConfigRecord, 'id' | 'updatedAt' | 'updatedBy'>
): Promise<PlatformConfigRecord> {
  const path = 'platform_config/global';
  const allowedModels: AiModelChoice[] = [
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-3.5-flash-lite'
  ];
  const payload = {
    id: 'global' as const,
    createLabModel: allowedModels.includes(config.createLabModel)
      ? config.createLabModel
      : 'gemini-4-hydrogen',
    tutorModel: allowedModels.includes(config.tutorModel)
      ? config.tutorModel
      : 'gemini-4-hydrogen',
    freeDailyAiLimit: Math.max(0, Math.min(10000, Math.round(Number(config.freeDailyAiLimit) || 0))),
    proDailyAiLimit: Math.max(1, Math.min(100000, Math.round(Number(config.proDailyAiLimit) || 1))),
    allowFreeAiCreate: Boolean(config.allowFreeAiCreate),
    maintenanceMode: Boolean(config.maintenanceMode),
    manualTestingMode: Boolean(config.manualTestingMode),
    announcementText: String(config.announcementText || '').trim().slice(0, 240),
    updatedBy: (adminUser.email || '').slice(0, 254),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'platform_config', 'global'), payload);
    return { ...payload, updatedAt: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function findActiveGrantForUser(email: string): Promise<SubscriptionGrantRecord | null> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const q = query(
      collection(db, 'subscription_grants'),
      where('email', '==', normalizedEmail),
      limit(5)
    );
    const snap = await getDocs(q);
    const now = Date.now();
    for (const d of snap.docs) {
      const grant = d.data() as SubscriptionGrantRecord;
      if (grant.status === 'active' && (grant.expiresAtMs === 0 || grant.expiresAtMs > now)) {
        return grant;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function ensureUserProfile(
  user: User,
  providerOverride?: 'google.com' | 'password'
): Promise<UserProfileRecord | null> {
  if (!user.uid || !user.email || !user.emailVerified) return null;

  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const provider: 'google.com' | 'password' =
    providerOverride ||
    (user.providerData.some(p => p.providerId === 'google.com') ? 'google.com' : 'password');

  try {
    const [snap, activeGrant] = await Promise.all([
      getDoc(ref),
      findActiveGrantForUser(user.email)
    ]);

    const todayKey = getTodayUtcDateKey();

    if (!snap.exists()) {
      const displayName = (user.displayName || user.email.split('@')[0] || 'Explorer').slice(0, 120);
      const newProfile = {
        uid: sanitizeId(user.uid),
        email: user.email.slice(0, 254),
        displayName,
        provider,
        role: 'student' as const,
        plan: activeGrant ? activeGrant.plan : ('free' as const),
        planStatus: 'active' as const,
        planExpiresAtMs: activeGrant ? activeGrant.expiresAtMs : 0,
        ...(activeGrant ? { appliedGrantId: activeGrant.id } : {}),
        dailyAiLimitOverride: activeGrant ? activeGrant.dailyAiLimitOverride : -1,
        aiRequestsToday: 0,
        aiQuotaDate: todayKey,
        experimentsCount: 0,
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(ref, newProfile);
      return {
        ...newProfile,
        lastLoginAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
    }

    const data = snap.data() as UserProfileRecord;

    if (activeGrant && data.appliedGrantId !== activeGrant.id) {
      await updateDoc(ref, {
        plan: activeGrant.plan,
        planStatus: 'active',
        planExpiresAtMs: activeGrant.expiresAtMs,
        dailyAiLimitOverride: activeGrant.dailyAiLimitOverride,
        appliedGrantId: activeGrant.id,
        updatedAt: serverTimestamp()
      });
      data.plan = activeGrant.plan;
      data.planStatus = 'active';
      data.planExpiresAtMs = activeGrant.expiresAtMs;
      data.dailyAiLimitOverride = activeGrant.dailyAiLimitOverride;
      data.appliedGrantId = activeGrant.id;
    }

    const nextAiCount = data.aiQuotaDate === todayKey ? Number(data.aiRequestsToday || 0) : 0;
    await updateDoc(ref, {
      displayName: (user.displayName || data.displayName || user.email.split('@')[0]).slice(0, 120),
      aiRequestsToday: nextAiCount,
      aiQuotaDate: todayKey,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return {
      ...data,
      aiRequestsToday: nextAiCount,
      aiQuotaDate: todayKey
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function incrementUserAiUsage(
  user: User,
  profile: UserProfileRecord | null
): Promise<UserProfileRecord | null> {
  if (!user.uid || !user.emailVerified) return profile;
  const todayKey = getTodayUtcDateKey();
  const nextCount =
    profile?.aiQuotaDate === todayKey ? Number(profile.aiRequestsToday || 0) + 1 : 1;
  const userPath = `users/${user.uid}`;

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      aiRequestsToday: nextCount,
      aiQuotaDate: todayKey,
      updatedAt: serverTimestamp()
    });
    return profile
      ? { ...profile, aiRequestsToday: nextCount, aiQuotaDate: todayKey }
      : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfileRecord | null> {
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export async function savePracticalRecordCloud(
  user: User,
  record: PracticalRecord
): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const docId = sanitizeId(record.id);
  const docPath = `practicals/${docId}`;
  const ref = doc(db, 'practicals', docId);

  const cleanSpec = {
    schemaVersion: '1.0' as const,
    labId: String(record.spec.labId || 'LAB_01').slice(0, 80),
    version: Math.max(1, Math.min(10000, Math.round(record.spec.version || 1))),
    labName: String(record.spec.labName || record.title || 'Untitled Lab').slice(0, 160),
    domain: String(record.spec.domain || 'physics').slice(0, 40),
    subtitle: String(record.spec.subtitle || '').slice(0, 200),
    aim: String(record.spec.aim || '').slice(0, 2000),
    theory: String(record.spec.theory || '').slice(0, 4000),
    procedure: String(record.spec.procedure || '').slice(0, 4000),
    result: String(record.spec.result || '').slice(0, 2000),
    vivaQuestions: Array.isArray(record.spec.vivaQuestions)
      ? record.spec.vivaQuestions.slice(0, 10).map(q => String(q).slice(0, 300))
      : [],
    components: (record.spec.components || []).slice(0, 40),
    connections: (record.spec.connections || []).slice(0, 60),
    controls: (record.spec.controls || []).slice(0, 30),
    outputs: (record.spec.outputs || []).slice(0, 24),
    simulation: record.spec.simulation,
    graph: record.spec.graph
  };

  const cleanAudit = (record.auditLog || []).slice(0, 80);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: docId,
        ownerId: sanitizeId(user.uid),
        ownerEmail: user.email.slice(0, 254),
        title: String(record.title || cleanSpec.labName).slice(0, 160),
        subject: String(record.subject || cleanSpec.domain).slice(0, 40),
        modelId: String(record.spec.simulation.modelId || 'ohms_law').slice(0, 40),
        status: record.status === 'Completed' ? 'Completed' : 'In Progress',
        duration: Math.max(0, Math.min(8640000, Number(record.duration || 0))),
        notes: String(record.notes || '').slice(0, 5000),
        dateCreated: Number(record.dateCreated || Date.now()),
        lastModified: Number(record.lastModified || Date.now()),
        spec: cleanSpec,
        auditLog: cleanAudit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        title: String(record.title || cleanSpec.labName).slice(0, 160),
        subject: String(record.subject || cleanSpec.domain).slice(0, 40),
        modelId: String(record.spec.simulation.modelId || 'ohms_law').slice(0, 40),
        status: record.status === 'Completed' ? 'Completed' : 'In Progress',
        duration: Math.max(0, Math.min(8640000, Number(record.duration || 0))),
        notes: String(record.notes || '').slice(0, 5000),
        lastModified: Number(record.lastModified || Date.now()),
        spec: cleanSpec,
        auditLog: cleanAudit,
        updatedAt: serverTimestamp()
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function loadUserPracticalsCloud(uid: string): Promise<PracticalRecord[]> {
  const path = 'practicals';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as PracticalRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deletePracticalCloud(id: string): Promise<void> {
  const docId = sanitizeId(id);
  const path = `practicals/${docId}`;
  try {
    await deleteDoc(doc(db, 'practicals', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadUserPaymentsCloud(uid: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as PaymentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAdminDashboardData(): Promise<{
  users: UserProfileRecord[];
  practicals: PracticalRecord[];
  payments: PaymentRecord[];
  accessKeys: AccessKeyRecord[];
  subscriptionGrants: SubscriptionGrantRecord[];
  platformConfig: PlatformConfigRecord;
}> {
  try {
    const [usersSnap, pracsSnap, paySnap, keysSnap, grantsSnap, config] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(150))),
      getDocs(query(collection(db, 'practicals'), limit(150))),
      getDocs(query(collection(db, 'payments'), limit(150))),
      getDocs(query(collection(db, 'access_keys'), limit(100))),
      getDocs(query(collection(db, 'subscription_grants'), limit(100))),
      loadPlatformConfig()
    ]);

    return {
      users: usersSnap.docs.map(d => d.data() as UserProfileRecord),
      practicals: pracsSnap.docs.map(d => d.data() as PracticalRecord),
      payments: paySnap.docs.map(d => d.data() as PaymentRecord),
      accessKeys: keysSnap.docs.map(d => d.data() as AccessKeyRecord),
      subscriptionGrants: grantsSnap.docs.map(d => d.data() as SubscriptionGrantRecord),
      platformConfig: config
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
  }
}

export async function adminToggleUserPlan(
  targetUid: string,
  nextPlan: SubscriptionPlan
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      plan: nextPlan,
      planStatus: 'active',
      planExpiresAtMs: nextPlan === 'pro_monthly' ? Date.now() + 30 * 24 * 60 * 60 * 1000 : 0,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserSubscription(params: {
  adminUser: User;
  targetUser: UserProfileRecord;
  plan: SubscriptionPlan;
  planStatus: 'active' | 'inactive' | 'expired';
  planExpiresAtMs: number;
  dailyAiLimitOverride: number;
  adminNotes: string;
  role: UserRole;
  resetTodayQuota?: boolean;
}): Promise<void> {
  const {
    adminUser,
    targetUser,
    plan,
    planStatus,
    planExpiresAtMs,
    dailyAiLimitOverride,
    adminNotes,
    role,
    resetTodayQuota
  } = params;
  const userPath = `users/${targetUser.uid}`;

  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      plan,
      planStatus,
      planExpiresAtMs: Math.max(0, Number(planExpiresAtMs) || 0),
      dailyAiLimitOverride: Math.max(-1, Math.min(100000, Math.round(dailyAiLimitOverride))),
      adminNotes: String(adminNotes || '').slice(0, 500),
      updatedAt: serverTimestamp()
    };

    if (resetTodayQuota) {
      updatePayload.aiRequestsToday = 0;
      updatePayload.aiQuotaDate = getTodayUtcDateKey();
    }

    if (isPrimaryAdminUser(adminUser) && targetUser.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      updatePayload.role = role;
      const adminDocRef = doc(db, 'admins', targetUser.uid);
      if (role === 'admin') {
        batch.set(adminDocRef, {
          uid: targetUser.uid,
          email: targetUser.email,
          createdAt: serverTimestamp()
        });
      } else {
        batch.delete(adminDocRef);
      }
    }

    batch.update(doc(db, 'users', targetUser.uid), updatePayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function adminSaveSubscriptionGrant(params: {
  adminUser: User;
  email: string;
  displayName: string;
  plan: SubscriptionPlan;
  durationDays: number;
  dailyAiLimitOverride: number;
  notes: string;
  existingUser?: UserProfileRecord | null;
}): Promise<SubscriptionGrantRecord> {
  const {
    adminUser,
    email,
    displayName,
    plan,
    durationDays,
    dailyAiLimitOverride,
    notes,
    existingUser
  } = params;

  const normalizedEmail = email.trim().toLowerCase().slice(0, 254);
  const id = sanitizeId(`grant_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const expiresAtMs =
    plan === 'pro_monthly' && durationDays > 0
      ? Date.now() + durationDays * 24 * 60 * 60 * 1000
      : 0;
  const cleanLimit = Math.max(-1, Math.min(100000, Math.round(dailyAiLimitOverride)));

  const recordPayload = {
    id,
    email: normalizedEmail,
    displayName: (displayName.trim() || normalizedEmail.split('@')[0]).slice(0, 120),
    plan,
    status: 'active' as const,
    dailyAiLimitOverride: cleanLimit,
    expiresAtMs,
    notes: notes.trim().slice(0, 300),
    grantedBy: (adminUser.email || ADMIN_EMAIL).slice(0, 254),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'subscription_grants', id), recordPayload);
    if (existingUser) {
      batch.update(doc(db, 'users', existingUser.uid), {
        plan,
        planStatus: 'active',
        planExpiresAtMs: expiresAtMs,
        dailyAiLimitOverride: cleanLimit,
        appliedGrantId: id,
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
    return { ...recordPayload, createdAt: Date.now(), updatedAt: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `subscription_grants/${id}`);
  }
}

export async function adminRevokeOrDeleteGrant(
  grantId: string,
  remove: boolean,
  linkedUsers: UserProfileRecord[] = []
): Promise<void> {
  const path = `subscription_grants/${grantId}`;
  try {
    const batch = writeBatch(db);
    const grantRef = doc(db, 'subscription_grants', grantId);
    if (remove) {
      batch.delete(grantRef);
    } else {
      batch.update(grantRef, {
        status: 'revoked',
        updatedAt: serverTimestamp()
      });
    }

    for (const u of linkedUsers) {
      if (u.appliedGrantId === grantId) {
        batch.update(doc(db, 'users', u.uid), {
          plan: 'free',
          planStatus: 'active',
          planExpiresAtMs: 0,
          dailyAiLimitOverride: -1,
          appliedGrantId: deleteField(),
          updatedAt: serverTimestamp()
        });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, remove ? OperationType.DELETE : OperationType.UPDATE, path);
  }
}

async function sha256Hex(raw: string): Promise<string> {
  const data = new TextEncoder().encode(raw);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function adminCreateAccessKey(params: {
  label: string;
  scopeUse: AccessKeyScopeUse;
  planTier: SubscriptionPlan;
  dailyLimit: number;
  assignedEmail: string;
  validDays: number;
  targetUser?: UserProfileRecord;
  customRawKey?: string;
}): Promise<{ record: AccessKeyRecord; rawTokenOnce: string }> {
  const { label, scopeUse, planTier, dailyLimit, assignedEmail, validDays, targetUser, customRawKey } = params;
  const cleanEmail = assignedEmail.trim().toLowerCase().slice(0, 254);
  if (!cleanEmail) {
    throw new Error('Please select a particular user with an active subscription.');
  }
  if (targetUser && !isUserProActive(targetUser)) {
    throw new Error('API keys can only be added for a user whose subscription is active.');
  }

  const trimmedCustom = (customRawKey || '').trim();
  if (trimmedCustom && trimmedCustom.length < 12) {
    throw new Error('Custom API key must be at least 12 characters long.');
  }

  const randomBytes = new Uint8Array(18);
  crypto.getRandomValues(randomBytes);
  const hexSuffix = Array.from(randomBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  const rawTokenOnce = trimmedCustom || `ailab_${hexSuffix}`;
  const keyHash = await sha256Hex(rawTokenOnce);
  const keyPrefix = rawTokenOnce.slice(0, Math.min(14, Math.max(4, rawTokenOnce.length - 4)));
  const id = sanitizeId(`key_${Date.now().toString(36)}_${hexSuffix.slice(0, 6)}`);
  const expiresAtMs = validDays > 0 ? Date.now() + validDays * 24 * 60 * 60 * 1000 : 0;

  const payload = {
    id,
    label: label.trim().slice(0, 100),
    keyPrefix,
    keyHash,
    scopeUse,
    planTier,
    dailyLimit: Math.max(1, Math.min(100000, Math.round(dailyLimit))),
    usageCount: 0,
    assignedEmail: cleanEmail,
    active: true,
    expiresAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'access_keys', id), payload);
    return {
      record: { ...payload, createdAt: Date.now(), updatedAt: Date.now() },
      rawTokenOnce
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `access_keys/${id}`);
  }
}

export async function adminToggleAccessKeyActive(keyId: string, active: boolean): Promise<void> {
  const path = `access_keys/${keyId}`;
  try {
    await updateDoc(doc(db, 'access_keys', keyId), {
      active,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminUpdateAccessKeyQuota(
  keyId: string,
  updates: { dailyLimit: number; scopeUse: AccessKeyScopeUse; planTier: SubscriptionPlan }
): Promise<void> {
  const path = `access_keys/${keyId}`;
  try {
    await updateDoc(doc(db, 'access_keys', keyId), {
      dailyLimit: Math.max(1, Math.min(100000, Math.round(updates.dailyLimit))),
      scopeUse: updates.scopeUse,
      planTier: updates.planTier,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteAccessKey(keyId: string): Promise<void> {
  const path = `access_keys/${keyId}`;
  try {
    await deleteDoc(doc(db, 'access_keys', keyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminRecordManualPayment(params: {
  targetUser: UserProfileRecord;
  amountInr: number;
  referenceId: string;
  durationDays: number;
}): Promise<string> {
  const { targetUser, amountInr, referenceId, durationDays } = params;
  const cleanRef = sanitizeId(referenceId || `manual_${Date.now().toString(36)}`);
  const paymentId = sanitizeId(`pay_adm_${cleanRef}`).slice(0, 128);
  const orderId = sanitizeId(`order_adm_${Date.now().toString(36)}`).slice(0, 64);
  const payId = sanitizeId(`pay_${cleanRef}`).slice(0, 64);
  const expiresAtMs = Date.now() + Math.max(1, durationDays) * 24 * 60 * 60 * 1000;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payments', paymentId), {
      id: paymentId,
      userId: targetUser.uid,
      userEmail: targetUser.email,
      planId: 'pro_monthly',
      amountInr: Math.max(0, Math.min(100000, Math.round(amountInr))),
      currency: 'INR',
      razorpayOrderId: orderId.length >= 8 ? orderId : `order_adm_${Date.now()}`,
      razorpayPaymentId: payId.length >= 8 ? payId : `pay_adm_${Date.now()}`,
      razorpaySignature: 'admin_manual_verified_grant',
      status: 'captured',
      createdAt: serverTimestamp()
    });
    batch.update(doc(db, 'users', targetUser.uid), {
      plan: 'pro_monthly',
      planStatus: 'active',
      planExpiresAtMs: expiresAtMs,
      lastPaymentId: paymentId,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
    return paymentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payments/${paymentId}`);
  }
}
