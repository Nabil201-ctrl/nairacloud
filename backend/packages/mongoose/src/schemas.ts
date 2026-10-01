import { Schema, model, models, type Model } from 'mongoose';
import { genCuid } from './cuid';
import {
  AbuseStatus,
  AgentJobStatus,
  InstanceStatus,
  InvoiceStatus,
  NodeStatus,
  OrgMemberRole,
  PaymentStatus,
  PlanStatus,
  ReferralStatus,
  Role,
  SubStatus,
  UserStatus,
  WalletTxnStatus,
  WalletTxnType,
} from './enums';

const mixed = Schema.Types.Mixed;

function jsonTransform(_doc: unknown, ret: Record<string, any>): void {
  if (ret._id != null) {
    ret.id = String(ret._id);
    delete ret._id;
  }
}

const baseOpts = {
  versionKey: false as const,
  autoIndex: false as const,
  toJSON: { transform: jsonTransform },
  toObject: { transform: jsonTransform },
};

const stringId = { type: String, default: genCuid };

// ── Identity ─────────────────────────────────────────────────────────────────

const userSchema = new Schema(
  {
    _id: stringId,
    email: { type: String, required: true },
    passwordHash: { type: String, required: true },
    name: { type: String },
    role: { type: String, enum: Object.values(Role), default: Role.CUSTOMER },
    status: {
      type: String,
      enum: Object.values(UserStatus),
      default: UserStatus.PENDING_VERIFICATION,
    },
    emailVerifiedAt: { type: Date },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String },
    lastLoginAt: { type: Date },
    lastLoginIp: { type: String },
    referredByUserId: { type: String },
    deletedAt: { type: Date },
    terminatedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const refreshTokenSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    hashedToken: { type: String },
    expiresAt: { type: Date },
    revokedAt: { type: Date },
    userAgent: { type: String },
    ip: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const organizationSchema = new Schema(
  {
    _id: stringId,
    name: { type: String },
    ownerId: { type: String },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const organizationMemberSchema = new Schema(
  {
    _id: stringId,
    organizationId: { type: String },
    userId: { type: String },
    role: { type: String, enum: Object.values(OrgMemberRole), default: OrgMemberRole.owner },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const sshKeySchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    name: { type: String },
    publicKey: { type: String },
    fingerprint: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const apiKeySchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    name: { type: String },
    prefix: { type: String },
    hashedKey: { type: String },
    lastUsedAt: { type: Date },
    revokedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

// ── Catalog / inventory ──────────────────────────────────────────────────────

const planSchema = new Schema(
  {
    _id: stringId,
    name: { type: String },
    slug: { type: String },
    description: { type: String },
    cpu: { type: Number },
    ramMb: { type: Number },
    storageGb: { type: Number },
    priceNgn: { type: Number },
    status: { type: String, enum: Object.values(PlanStatus), default: PlanStatus.ACTIVE },
    sortOrder: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const nodeSchema = new Schema(
  {
    _id: stringId,
    name: { type: String },
    provider: { type: String },
    region: { type: String },
    hostname: { type: String },
    agentVersion: { type: String },
    agentTargetVersion: { type: String },
    ip: { type: String },
    agentUrl: { type: String },
    agentHmacSecret: { type: String },
    sshUser: { type: String },
    sshPort: { type: Number },
    sshPasswordEnc: { type: String },
    sshKeyPrivateEnc: { type: String },
    onboardError: { type: String },
    onboardedAt: { type: Date },
    totalCpu: { type: Number },
    totalRamMb: { type: Number },
    totalStorageGb: { type: Number },
    reservedCpu: { type: Number },
    reservedRamMb: { type: Number },
    reservedStorageGb: { type: Number },
    sellPlan: mixed,
    allocatedCpu: { type: Number, default: 0 },
    allocatedRamMb: { type: Number, default: 0 },
    allocatedStorageGb: { type: Number, default: 0 },
    commandLog: mixed,
    status: { type: String, enum: Object.values(NodeStatus), default: NodeStatus.ONLINE },
    lastHeartbeatAt: { type: Date },
    lastHeartbeatMeta: mixed,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const instanceSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    organizationId: { type: String },
    nodeId: { type: String },
    planId: { type: String },
    hostname: { type: String },
    ip: { type: String },
    sshPort: { type: Number },
    image: { type: String },
    sshKeyId: { type: String },
    authMethod: {
      type: String,
      enum: ['ssh-key', 'password'],
      default: 'ssh-key',
    },
    rootPasswordEnc: { type: String },
    status: { type: String, enum: Object.values(InstanceStatus), default: InstanceStatus.CREATING },
    providerRef: { type: String },
    errorMessage: { type: String },
    autoRenew: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    deletedAt: { type: Date },
  },
  baseOpts,
);

const waitlistEntrySchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    instanceId: { type: String },
    planId: { type: String },
    status: { type: String, default: 'waiting' },
    createdAt: { type: Date, default: Date.now },
    fulfilledAt: { type: Date },
  },
  baseOpts,
);

const agentJobSchema = new Schema(
  {
    _id: stringId,
    nodeId: { type: String },
    instanceId: { type: String },
    type: { type: String },
    payload: mixed,
    status: { type: String, enum: Object.values(AgentJobStatus), default: AgentJobStatus.PENDING },
    attempts: { type: Number, default: 0 },
    error: { type: String },
    createdAt: { type: Date, default: Date.now },
    ackedAt: { type: Date },
    completedAt: { type: Date },
  },
  baseOpts,
);

// ── Billing ──────────────────────────────────────────────────────────────────

const subscriptionSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    instanceId: { type: String },
    planId: { type: String },
    status: { type: String, enum: Object.values(SubStatus), default: SubStatus.ACTIVE },
    nextBillingDate: { type: Date },
    graceEndsAt: { type: Date },
    cancelledAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const paymentSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    subscriptionId: { type: String },
    instanceId: { type: String },
    provider: { type: String, default: 'paystack' },
    reference: { type: String },
    amountNgn: { type: Number },
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING },
    authorizationCode: { type: String },
    rawPayload: mixed,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const invoiceSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    subscriptionId: { type: String },
    paymentId: { type: String },
    amountNgn: { type: Number },
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: Object.values(InvoiceStatus), default: InvoiceStatus.DUE },
    dueDate: { type: Date },
    paidAt: { type: Date },
    pdfUrl: { type: String },
    number: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const paymentMethodSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    provider: { type: String, default: 'paystack' },
    authorizationCode: { type: String },
    last4: { type: String },
    cardType: { type: String },
    bank: { type: String },
    expMonth: { type: String },
    expYear: { type: String },
    reusable: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

// ── Wallet ───────────────────────────────────────────────────────────────────

const walletSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    balance: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const walletTransactionSchema = new Schema(
  {
    _id: stringId,
    walletId: { type: String },
    amount: { type: Number },
    type: { type: String, enum: Object.values(WalletTxnType) },
    status: {
      type: String,
      enum: Object.values(WalletTxnStatus),
      default: WalletTxnStatus.PENDING,
    },
    reference: { type: String },
    description: { type: String },
    metadata: mixed,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const referralSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    code: { type: String },
    totalSignups: { type: Number, default: 0 },
    totalEarned: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const referralHistorySchema = new Schema(
  {
    _id: stringId,
    referralId: { type: String },
    referredId: { type: String },
    email: { type: String },
    amount: { type: Number },
    status: { type: String, enum: Object.values(ReferralStatus), default: ReferralStatus.PENDING },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

// ── Usage / ops ──────────────────────────────────────────────────────────────

const usageMetricSchema = new Schema(
  {
    _id: stringId,
    instanceId: { type: String },
    cpuPct: { type: Number },
    ramMb: { type: Number },
    diskGb: { type: Number },
    networkMb: { type: Number },
    timestamp: { type: Date, default: Date.now },
  },
  baseOpts,
);

const usageRollupSchema = new Schema(
  {
    _id: stringId,
    instanceId: { type: String },
    period: { type: String },
    periodStart: { type: Date },
    avgCpuPct: { type: Number },
    avgRamMb: { type: Number },
    avgDiskGb: { type: Number },
    avgNetworkMb: { type: Number },
    samples: { type: Number },
  },
  baseOpts,
);

const auditLogSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    action: { type: String },
    resource: { type: String },
    metadata: mixed,
    ip: { type: String },
    userAgent: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  baseOpts,
);

const supportTicketSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    category: { type: String },
    subject: { type: String },
    status: { type: String, default: 'open' },
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    assigneeId: { type: String },
    assignedAt: { type: Date },
    dueAt: { type: Date },
    slaBreachedAt: { type: Date },
    firstResponseAt: { type: Date },
    resolvedAt: { type: Date },
    metadata: mixed,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const supportMessageSchema = new Schema(
  {
    _id: stringId,
    ticketId: { type: String },
    authorId: { type: String },
    body: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const supportMacroSchema = new Schema(
  {
    _id: stringId,
    name: { type: String, required: true },
    body: { type: String, required: true },
    category: { type: String },
    createdBy: { type: String },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const incidentSchema = new Schema(
  {
    _id: stringId,
    title: { type: String },
    component: { type: String },
    status: { type: String },
    message: { type: String },
    startedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const notificationSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    type: { type: String },
    title: { type: String },
    body: { type: String },
    readAt: { type: Date },
    metadata: mixed,
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const notificationSettingsSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String },
    emailInstanceAlerts: { type: Boolean, default: true },
    emailBillingAlerts: { type: Boolean, default: true },
    emailMarketing: { type: Boolean, default: false },
    inAppAlerts: { type: Boolean, default: true },
  },
  baseOpts,
);

const abuseCaseSchema = new Schema(
  {
    _id: stringId,
    instanceId: { type: String },
    userId: { type: String },
    reason: { type: String },
    status: { type: String, enum: Object.values(AbuseStatus), default: AbuseStatus.OPEN },
    evidence: mixed,
    createdAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
    resolvedBy: { type: String },
  },
  baseOpts,
);

const systemSettingSchema = new Schema(
  {
    _id: stringId,
    key: { type: String },
    value: mixed,
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const alertEmailCooldownSchema = new Schema(
  {
    _id: stringId,
    key: { type: String, required: true, unique: true },
    sentCount: { type: Number, default: 0 },
    lastSentAt: { type: Date },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

// ── Legal Compliance ───────────────────────────────────────────────────────────

const legalAcceptanceSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String, required: true, index: true },
    documentType: {
      type: String,
      enum: ['terms', 'privacy', 'cookies', 'acceptable-use', 'dpa'],
      required: true,
    },
    version: { type: String, required: true },
    acceptedAt: { type: Date, default: Date.now },
    ip: { type: String },
    userAgent: { type: String },
    method: {
      type: String,
      enum: ['signup', 'login', 'settings', 'forced', 'api'],
      default: 'signup',
    },
    createdAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const cookieConsentSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String, index: true },
    sessionId: { type: String, index: true },
    essential: { type: Boolean, default: true },
    analytics: { type: Boolean, default: false },
    preferences: { type: Boolean, default: false },
    marketing: { type: Boolean, default: false },
    bannerVersion: { type: String },
    ipHash: { type: String },
    userAgent: { type: String },
    consentAt: { type: Date, default: Date.now },
    withdrawnAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const dataSubjectRequestSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: [
        'access',
        'rectification',
        'erasure',
        'portability',
        'restriction',
        'objection',
        'withdraw-consent',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'verifying', 'processing', 'completed', 'rejected', 'cancelled'],
      default: 'pending',
    },
    requestData: { type: mixed },
    responseData: { type: mixed },
    verificationToken: { type: String },
    verificationExpiresAt: { type: Date },
    verifiedAt: { type: Date },
    completedAt: { type: Date },
    rejectedReason: { type: String },
    assignedTo: { type: String },
    ip: { type: String },
    userAgent: { type: String },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const breachNotificationSchema = new Schema(
  {
    _id: stringId,
    incidentId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: { type: String },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    status: {
      type: String,
      enum: [
        'detected',
        'contained',
        'investigating',
        'notified-dpa',
        'notified-users',
        'resolved',
      ],
      default: 'detected',
    },
    personalDataAffected: { type: Boolean, default: false },
    dataCategories: [{ type: String }],
    estimatedSubjects: { type: Number },
    dpaNotifiedAt: { type: Date },
    dpaReference: { type: String },
    usersNotifiedAt: { type: Date },
    notificationChannels: [{ type: String }],
    containmentActions: [{ type: String }],
    rootCause: { type: String },
    preventionMeasures: [{ type: String }],
    detectedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const subprocessorSchema = new Schema(
  {
    _id: stringId,
    name: { type: String, required: true },
    legalEntity: { type: String },
    purpose: { type: String, required: true },
    location: { type: String },
    transferMechanism: { type: String },
    certifications: [{ type: String }],
    dpAddendumSigned: { type: Boolean, default: false },
    dpAddendumDate: { type: Date },
    isActive: { type: Boolean, default: true },
    addedAt: { type: Date, default: Date.now },
    removedAt: { type: Date },
    noticeSentAt: { type: Date },
    objectionDeadline: { type: Date },
    metadata: mixed,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const subprocessorObjectionSchema = new Schema(
  {
    _id: stringId,
    subprocessorId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    reason: { type: String },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'resolved'],
      default: 'pending',
    },
    resolvedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const legalAuditLogSchema = new Schema(
  {
    _id: stringId,
    userId: { type: String, index: true },
    eventType: {
      type: String,
      enum: [
        'terms_accepted',
        'privacy_accepted',
        'cookies_accepted',
        'cookies_withdrawn',
        'dsar_submitted',
        'dsar_verified',
        'dsar_completed',
        'dsar_rejected',
        'breach_detected',
        'breach_notified_dpa',
        'breach_notified_users',
        'breach_resolved',
        'subprocessor_added',
        'subprocessor_removed',
        'subprocessor_objection',
        'legal_version_changed',
        'data_exported',
        'data_deleted',
        'rectification_requested',
        'restriction_requested',
        'objection_processed',
      ],
      required: true,
    },
    documentType: { type: String },
    documentVersion: { type: String },
    details: mixed,
    ip: { type: String },
    userAgent: { type: String },
    requestId: { type: String },
    correlationId: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { ...baseOpts, autoIndex: true },
);

const legalVersionSchema = new Schema(
  {
    _id: stringId,
    documentType: {
      type: String,
      enum: ['terms', 'privacy', 'cookies', 'acceptable-use', 'dpa'],
      required: true,
      unique: true,
    },
    version: { type: String, required: true },
    effectiveDate: { type: Date, required: true },
    changeSummary: { type: String },
    requiresReacceptance: { type: Boolean, default: false },
    publishedAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

const agentReleaseSchema = new Schema(
  {
    _id: stringId,
    version: { type: String, required: true },
    sha256: { type: String, required: true },
    sizeBytes: { type: Number },
    fileName: { type: String },
    notes: { type: String },
    uploadedBy: { type: String },
    active: { type: Boolean, default: false },
    data: { type: Buffer },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  baseOpts,
);

export function getModel(name: string, schema: Schema): Model<any> {
  // Collection names in the live DB match Prisma model names exactly
  // (e.g. `Node`, `Instance`) — Mongoose pluralizes by default, so pin it.
  return (models[name] as Model<any>) ?? model<any>(name, schema, name);
}

export type DocumentLike = any;

const UserModel = getModel('User', userSchema);
const RefreshTokenModel = getModel('RefreshToken', refreshTokenSchema);
const OrganizationModel = getModel('Organization', organizationSchema);
const OrganizationMemberModel = getModel('OrganizationMember', organizationMemberSchema);
const SshKeyModel = getModel('SshKey', sshKeySchema);
const ApiKeyModel = getModel('ApiKey', apiKeySchema);
const PlanModel = getModel('Plan', planSchema);
const NodeModel = getModel('Node', nodeSchema);
const InstanceModel = getModel('Instance', instanceSchema);
const WaitlistEntryModel = getModel('WaitlistEntry', waitlistEntrySchema);
const AgentJobModel = getModel('AgentJob', agentJobSchema);
const SubscriptionModel = getModel('Subscription', subscriptionSchema);
const PaymentModel = getModel('Payment', paymentSchema);
const InvoiceModel = getModel('Invoice', invoiceSchema);
const PaymentMethodModel = getModel('PaymentMethod', paymentMethodSchema);
const WalletModel = getModel('Wallet', walletSchema);
const WalletTransactionModel = getModel('WalletTransaction', walletTransactionSchema);
const ReferralModel = getModel('Referral', referralSchema);
const ReferralHistoryModel = getModel('ReferralHistory', referralHistorySchema);
const UsageMetricModel = getModel('UsageMetric', usageMetricSchema);
const UsageRollupModel = getModel('UsageRollup', usageRollupSchema);
const AuditLogModel = getModel('AuditLog', auditLogSchema);
const SupportTicketModel = getModel('SupportTicket', supportTicketSchema);
const SupportMessageModel = getModel('SupportMessage', supportMessageSchema);
const SupportMacroModel = getModel('SupportMacro', supportMacroSchema);
const IncidentModel = getModel('Incident', incidentSchema);
const NotificationModel = getModel('Notification', notificationSchema);
const NotificationSettingsModel = getModel('NotificationSettings', notificationSettingsSchema);
const AbuseCaseModel = getModel('AbuseCase', abuseCaseSchema);
const SystemSettingModel = getModel('SystemSetting', systemSettingSchema);
const AlertEmailCooldownModel = getModel('AlertEmailCooldown', alertEmailCooldownSchema);
const LegalAcceptanceModel = getModel('LegalAcceptance', legalAcceptanceSchema);
const CookieConsentModel = getModel('CookieConsent', cookieConsentSchema);
const DataSubjectRequestModel = getModel('DataSubjectRequest', dataSubjectRequestSchema);
const BreachNotificationModel = getModel('BreachNotification', breachNotificationSchema);
const SubprocessorModel = getModel('Subprocessor', subprocessorSchema);
const SubprocessorObjectionModel = getModel('SubprocessorObjection', subprocessorObjectionSchema);
const LegalAuditLogModel = getModel('LegalAuditLog', legalAuditLogSchema);
const LegalVersionModel = getModel('LegalVersion', legalVersionSchema);
const AgentReleaseModel = getModel('AgentRelease', agentReleaseSchema);

export {
  AbuseCaseModel,
  AgentJobModel,
  AgentReleaseModel,
  AlertEmailCooldownModel,
  ApiKeyModel,
  AuditLogModel,
  BreachNotificationModel,
  CookieConsentModel,
  DataSubjectRequestModel,
  IncidentModel,
  InstanceModel,
  InvoiceModel,
  LegalAcceptanceModel,
  LegalAuditLogModel,
  LegalVersionModel,
  NodeModel,
  NotificationModel,
  NotificationSettingsModel,
  OrganizationMemberModel,
  OrganizationModel,
  PaymentMethodModel,
  PaymentModel,
  PlanModel,
  ReferralHistoryModel,
  ReferralModel,
  RefreshTokenModel,
  SshKeyModel,
  SubprocessorModel,
  SubprocessorObjectionModel,
  SubscriptionModel,
  SupportMacroModel,
  SupportMessageModel,
  SupportTicketModel,
  SystemSettingModel,
  UsageMetricModel,
  UsageRollupModel,
  UserModel,
  WaitlistEntryModel,
  WalletModel,
  WalletTransactionModel,
};

export type UserDocument = typeof UserModel extends Model<infer D> ? D : never;
export type OrganizationDocument = typeof OrganizationModel extends Model<infer D> ? D : never;
export type InstanceDocument = typeof InstanceModel extends Model<infer D> ? D : never;
export type AuditLogDocument = typeof AuditLogModel extends Model<infer D> ? D : never;
export type LegalAcceptanceDocument =
  typeof LegalAcceptanceModel extends Model<infer D> ? D : never;
export type LegalVersionDocument = typeof LegalVersionModel extends Model<infer D> ? D : never;
export type CookieConsentDocument = typeof CookieConsentModel extends Model<infer D> ? D : never;
export type DataSubjectRequestDocument =
  typeof DataSubjectRequestModel extends Model<infer D> ? D : never;
export type BreachNotificationDocument =
  typeof BreachNotificationModel extends Model<infer D> ? D : never;
export type SubprocessorDocument = typeof SubprocessorModel extends Model<infer D> ? D : never;
export type SubprocessorObjectionDocument =
  typeof SubprocessorObjectionModel extends Model<infer D> ? D : never;
export type LegalAuditLogDocument = typeof LegalAuditLogModel extends Model<infer D> ? D : never;
