/**
 * Phase 0 Payload-First Security TDD Suite for AI Lab Builder Firestore Rules.
 * Verifies every Dirty Dozen attack vector and valid workflow contract.
 */

export interface DirtyDozenCase {
  id: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED' | 'ALLOW';
  guardRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 'DD-01-privilege-escalation',
    collectionPath: '/users/user_abc',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      uid: 'user_abc',
      email: 'student@gmail.com',
      displayName: 'Mallory',
      provider: 'google.com',
      role: 'admin',
      plan: 'free',
      planStatus: 'active',
      planExpiresAtMs: 0,
      experimentsCount: 0
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: "incoming().role == 'student' && incoming().plan == 'free'"
  },
  {
    id: 'DD-02-shadow-field-injection',
    collectionPath: '/users/user_abc',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      uid: 'user_abc',
      email: 'student@gmail.com',
      displayName: 'Mallory',
      provider: 'google.com',
      role: 'student',
      plan: 'free',
      planStatus: 'active',
      planExpiresAtMs: 0,
      experimentsCount: 0,
      isVerifiedAdmin: true
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'data.keys().hasOnly(...)'
  },
  {
    id: 'DD-03-unverified-admin-email-spoof',
    collectionPath: '/users',
    operation: 'list',
    auth: { uid: 'spoof_uid', email: 'vishvanathmokashi@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'request.auth.token.email_verified == true'
  },
  {
    id: 'DD-04-pii-blanket-read',
    collectionPath: '/users/victim_uid',
    operation: 'get',
    auth: { uid: 'attacker_uid', email: 'attacker@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'isOwner(userId) || isAdmin()'
  },
  {
    id: 'DD-05-orphan-practical-hijack',
    collectionPath: '/practicals/prac_01',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@gmail.com', email_verified: true },
    payload: {
      id: 'prac_01',
      ownerId: 'victim_uid',
      ownerEmail: 'victim@gmail.com',
      title: 'Forged Lab'
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'data.ownerId == request.auth.uid'
  },
  {
    id: 'DD-06-unbacked-pro-plan-upgrade',
    collectionPath: '/users/user_abc',
    operation: 'update',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      plan: 'pro_monthly',
      planStatus: 'active',
      lastPaymentId: 'nonexistent_payment_id'
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'existsAfter(/databases/$(database)/documents/payments/$(incoming().lastPaymentId))'
  },
  {
    id: 'DD-07-tamper-captured-payment',
    collectionPath: '/payments/pay_01',
    operation: 'update',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: { amountInr: 1 },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'allow update, delete: if isAdmin()'
  },
  {
    id: 'DD-08-user-payment-record',
    collectionPath: '/payments/pay_02',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      id: 'pay_02',
      userId: 'user_abc',
      userEmail: 'student@gmail.com',
      planId: 'pro_monthly',
      amountInr: 299,
      currency: 'INR',
      razorpayOrderId: 'order_12345678',
      razorpayPaymentId: 'pay_12345678',
      razorpaySignature: 'not-a-valid-sha256-hex',
      status: 'captured'
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'isAdmin()'
  },
  {
    id: 'DD-09-client-timestamp-forgery',
    collectionPath: '/practicals/prac_02',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      id: 'prac_02',
      ownerId: 'user_abc',
      createdAt: '2020-01-01T00:00:00Z'
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'incoming().createdAt == request.time'
  },
  {
    id: 'DD-10-path-id-poisoning',
    collectionPath: '/practicals/bad$id_with_invalid_chars',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'isValidId(practicalId)'
  },
  {
    id: 'DD-11-array-exhaustion-dow',
    collectionPath: '/practicals/prac_03',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: {
      id: 'prac_03',
      ownerId: 'user_abc',
      auditLog: new Array(120).fill({ operationId: 'x' })
    },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'data.auditLog.size() <= 80'
  },
  {
    id: 'DD-12-client-admin-registry-write',
    collectionPath: '/admins/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@gmail.com', email_verified: true },
    payload: { uid: 'attacker_uid', email: 'attacker@gmail.com' },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'isPrimaryAdmin()'
  },
  {
    id: 'DD-13-student-platform-config-tamper',
    collectionPath: '/platform_config/global',
    operation: 'update',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: { freeDailyAiLimit: 9999 },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'isAdmin() && isValidPlatformConfig(incoming(), configId)'
  },
  {
    id: 'DD-14-student-access-keys-read',
    collectionPath: '/access_keys',
    operation: 'list',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'allow get, list: if isAdmin()'
  },
  {
    id: 'DD-15-student-forged-subscription-grant',
    collectionPath: '/subscription_grants/grant_custom',
    operation: 'create',
    auth: { uid: 'user_abc', email: 'student@gmail.com', email_verified: true },
    payload: { email: 'student@gmail.com', plan: 'pro_monthly', status: 'active' },
    expectedResult: 'PERMISSION_DENIED',
    guardRule: 'allow create: if isAdmin()'
  }
];
