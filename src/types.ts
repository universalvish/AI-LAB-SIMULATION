export type LabDomain =
  | 'physics'
  | 'electrical'
  | 'electronics'
  | 'mechanics'
  | 'chemistry'
  | 'optics'
  | 'thermodynamics'
  | 'biology';

export type SimulationModelId =
  | 'ohms_law'
  | 'rc_circuit'
  | 'pendulum'
  | 'spring_mass'
  | 'projectile'
  | 'ideal_gas'
  | 'acid_base_titration'
  | 'optics_refraction'
  | 'wave_motion'
  | 'universal_stem';

export type ComponentType =
  | 'power_source'
  | 'resistor'
  | 'capacitor'
  | 'switch'
  | 'ammeter'
  | 'voltmeter'
  | 'pendulum_bob'
  | 'spring'
  | 'mass_block'
  | 'launcher'
  | 'environment'
  | 'sensor'
  | 'gas_chamber'
  | 'burette'
  | 'flask'
  | 'light_source'
  | 'prism_medium'
  | 'wave_generator'
  | 'param_node';

export interface LabPosition {
  x: number;
  y: number;
}

export interface LabComponent {
  id: string;
  type: ComponentType;
  label: string;
  properties: Record<string, number | boolean | string>;
  position: LabPosition;
}

export interface LabConnection {
  id: string;
  from: string;
  to: string;
}

export interface LabControl {
  id: string;
  componentId: string;
  property: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface LabOutput {
  key: string;
  label: string;
  unit: string;
  value: number;
  formulaText?: string;
}

export interface LabGraphConfig {
  xKey: string;
  yKey: string;
  xLabel: string;
  yLabel: string;
}

export type UniversalVisualStyle =
  | 'beaker'
  | 'optics'
  | 'wave'
  | 'thermal'
  | 'mechanics'
  | 'circuit';

export type UniversalCurveMode =
  | 'linear'
  | 'inverse'
  | 'quadratic'
  | 'exponential'
  | 'sine'
  | 'sigmoid';

export interface UniversalOutputFormula {
  key: string;
  label: string;
  unit: string;
  formulaText: string;
  mode: 'product' | 'ratio' | 'power' | 'exponential_decay' | 'sum';
  coefficient: number;
  xIndex: number;
  yIndex?: number;
  xPower?: number;
  yPower?: number;
}

export interface UniversalSimulationConfig {
  visualStyle: UniversalVisualStyle;
  curveMode: UniversalCurveMode;
  apparatusSummary: string;
  outputs: UniversalOutputFormula[];
}

export interface LabSpec {
  schemaVersion: '1.0';
  labId: string;
  version: number;
  labName: string;
  domain: LabDomain;
  subtitle?: string;
  aim: string;
  theory: string;
  procedure: string;
  result: string;
  vivaQuestions: string[];
  components: LabComponent[];
  connections: LabConnection[];
  controls: LabControl[];
  outputs: LabOutput[];
  simulation: {
    modelId: SimulationModelId;
    settings: Record<string, number | boolean>;
    universalConfig?: UniversalSimulationConfig;
  };
  graph: LabGraphConfig;
}

export type PatchOperationType =
  | 'UPDATE_COMPONENT'
  | 'ADD_COMPONENT'
  | 'REMOVE_COMPONENT'
  | 'MOVE_COMPONENT'
  | 'CONNECT'
  | 'DISCONNECT';

export interface PatchOperation {
  operationId: string;
  baseVersion: number;
  operation: PatchOperationType;
  targetId?: string;
  updates?: {
    label?: string;
    properties?: Record<string, number | boolean | string>;
    position?: LabPosition;
    component?: Partial<LabComponent> & { type: ComponentType };
    connection?: { from: string; to: string };
    unitOverrides?: Record<string, string>;
  };
}

export interface AuditRecord {
  operationId: string;
  timestamp: number;
  operation: PatchOperationType | 'CREATE_LAB' | 'UNDO' | 'REDO';
  targetId?: string;
  summary: string;
  oldValue?: string;
  newValue?: string;
  baseVersion: number;
  resultingVersion: number;
  status: 'accepted' | 'rejected' | 'pending_confirmation';
  reason?: string;
}

export interface ComponentPropertySpec {
  key: string;
  label: string;
  type: 'number' | 'boolean';
  unit: string;
  defaultValue: number | boolean;
  min?: number;
  max?: number;
  step?: number;
  editable: boolean;
}

export interface ComponentMetadata {
  type: ComponentType;
  displayName: string;
  category: 'electrical' | 'physics' | 'chemistry' | 'optics' | 'instrumentation';
  defaultLabelPrefix: string;
  properties: ComponentPropertySpec[];
  connectable: boolean;
}

export interface PracticalRecord {
  id: string;
  title: string;
  subject: LabDomain | string;
  dateCreated: number;
  lastModified: number;
  status: 'In Progress' | 'Completed';
  duration: number;
  notes: string;
  spec: LabSpec;
  auditLog?: AuditRecord[];
  ownerId?: string;
  ownerEmail?: string;
}

export type SubscriptionPlan = 'free' | 'pro_monthly';
export type UserRole = 'student' | 'admin';
export type AiModelChoice =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-3.5-flash-lite';

export type AccessKeyScopeUse =
  | 'experiment_generation'
  | 'lab_assistant'
  | 'classroom_batch'
  | 'data_export'
  | 'full_stem_suite';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  provider: 'google.com' | 'password';
  role: UserRole;
  plan: SubscriptionPlan;
  planStatus: 'active' | 'inactive' | 'expired';
  planExpiresAtMs: number;
  lastPaymentId?: string;
  appliedGrantId?: string;
  experimentsCount: number;
  aiRequestsToday?: number;
  aiQuotaDate?: string;
  dailyAiLimitOverride?: number;
  adminNotes?: string;
  lastLoginAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userEmail: string;
  planId: 'pro_monthly';
  amountInr: number;
  currency: 'INR';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  status: 'captured' | 'failed';
  createdAt?: unknown;
}

export interface PlatformConfigRecord {
  id: 'global';
  createLabModel: AiModelChoice;
  tutorModel: AiModelChoice;
  freeDailyAiLimit: number;
  proDailyAiLimit: number;
  allowFreeAiCreate: boolean;
  maintenanceMode: boolean;
  manualTestingMode: boolean;
  announcementText: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AccessKeyRecord {
  id: string;
  label: string;
  keyPrefix: string;
  keyHash: string;
  scopeUse: AccessKeyScopeUse;
  planTier: SubscriptionPlan;
  dailyLimit: number;
  usageCount: number;
  assignedEmail: string;
  active: boolean;
  expiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionGrantRecord {
  id: string;
  email: string;
  displayName: string;
  plan: SubscriptionPlan;
  status: 'active' | 'revoked';
  dailyAiLimitOverride: number;
  expiresAtMs: number;
  notes: string;
  grantedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteControlConfig {
  siteName: string;
  heroTitle: string;
  heroSubtitle: string;
  aboutTitle: string;
  aboutDescription: string;
  howToUseSteps: string[];
  supportEmail: string;
  featuredSimIds: string[];
  showInfoShowcase: boolean;
  showAdminButton: boolean;
  requireLoginOtp: boolean;
  freeTrialEnabled: boolean;
  freeTrialDays: number;
  freeTrialDailyAiLimit: number;
  freeTrialTitle: string;
  freeTrialDescription: string;
  defaultLanguage?: string;
  enabledLanguages?: string[];
  allowUserLanguageSelection?: boolean;
  updatedAtMs?: number;
  updatedBy?: string;
}

export interface UserTrialStatus {
  hasUsedTrial: boolean;
  active: boolean;
  activatedAtMs: number;
  expiresAtMs: number;
  trialDays: number;
  dailyAiLimit: number;
}


