export const Role = {
  CUSTOMER: 'CUSTOMER',
  ADMIN: 'ADMIN',
  SUPPORT: 'SUPPORT',
  PARTNER: 'PARTNER',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const UserStatus = {
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  TERMINATED: 'TERMINATED',
  DELETED: 'DELETED',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

export const PlanStatus = {
  ACTIVE: 'ACTIVE',
  LIMITED: 'LIMITED',
  DISABLED: 'DISABLED',
} as const;
export type PlanStatus = (typeof PlanStatus)[keyof typeof PlanStatus];

export const NodeStatus = {
  ONLINE: 'ONLINE',
  DEGRADED: 'DEGRADED',
  DRAINING: 'DRAINING',
  OFFLINE: 'OFFLINE',
  MAINTENANCE: 'MAINTENANCE',
  PROVISIONING: 'PROVISIONING',
  FAILED: 'FAILED',
} as const;
export type NodeStatus = (typeof NodeStatus)[keyof typeof NodeStatus];

export const InstanceStatus = {
  CREATING: 'CREATING',
  WAITLISTED: 'WAITLISTED',
  BOOTING: 'BOOTING',
  RUNNING: 'RUNNING',
  STOPPING: 'STOPPING',
  STOPPED: 'STOPPED',
  REBUILDING: 'REBUILDING',
  RESTARTING: 'RESTARTING',
  DEGRADED: 'DEGRADED',
  ERROR: 'ERROR',
  DELETING: 'DELETING',
  DELETED: 'DELETED',
  SUSPENDED: 'SUSPENDED',
} as const;
export type InstanceStatus = (typeof InstanceStatus)[keyof typeof InstanceStatus];

export const SubStatus = {
  ACTIVE: 'ACTIVE',
  GRACE: 'GRACE',
  SUSPENDED: 'SUSPENDED',
  CANCELLED: 'CANCELLED',
} as const;
export type SubStatus = (typeof SubStatus)[keyof typeof SubStatus];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const InvoiceStatus = {
  PAID: 'PAID',
  DUE: 'DUE',
  FAILED: 'FAILED',
  VOID: 'VOID',
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const OrgMemberRole = {
  owner: 'owner',
  member: 'member',
} as const;
export type OrgMemberRole = (typeof OrgMemberRole)[keyof typeof OrgMemberRole];

export const AgentJobStatus = {
  PENDING: 'PENDING',
  ACKED: 'ACKED',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;
export type AgentJobStatus = (typeof AgentJobStatus)[keyof typeof AgentJobStatus];

export const AbuseStatus = {
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const;
export type AbuseStatus = (typeof AbuseStatus)[keyof typeof AbuseStatus];

export const WalletTxnType = {
  CREDIT: 'CREDIT',
  DEBIT: 'DEBIT',
} as const;
export type WalletTxnType = (typeof WalletTxnType)[keyof typeof WalletTxnType];

export const WalletTxnStatus = {
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
} as const;
export type WalletTxnStatus = (typeof WalletTxnStatus)[keyof typeof WalletTxnStatus];

export const ReferralStatus = {
  PENDING: 'PENDING',
  PAID_OUT: 'PAID_OUT',
  CANCELLED: 'CANCELLED',
} as const;
export type ReferralStatus = (typeof ReferralStatus)[keyof typeof ReferralStatus];

export const ClusterStatus = {
  PROVISIONING: 'PROVISIONING',
  RUNNING: 'RUNNING',
  STOPPED: 'STOPPED',
  FAILED: 'FAILED',
  DELETING: 'DELETING',
  DELETED: 'DELETED',
} as const;
export type ClusterStatus = (typeof ClusterStatus)[keyof typeof ClusterStatus];

export const BackupStatus = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  UPLOADING: 'UPLOADING',
  READY: 'READY',
  FAILED: 'FAILED',
} as const;
export type BackupStatus = (typeof BackupStatus)[keyof typeof BackupStatus];

export const LegalDocumentType = {
  TERMS: 'terms',
  PRIVACY: 'privacy',
  COOKIES: 'cookies',
  ACCEPTABLE_USE: 'acceptable-use',
  DPA: 'dpa',
} as const;
export type LegalDocumentType = (typeof LegalDocumentType)[keyof typeof LegalDocumentType];

export const LegalAcceptanceMethod = {
  SIGNUP: 'signup',
  LOGIN: 'login',
  SETTINGS: 'settings',
  FORCED: 'forced',
  API: 'api',
} as const;
export type LegalAcceptanceMethod =
  (typeof LegalAcceptanceMethod)[keyof typeof LegalAcceptanceMethod];

export const DataSubjectRequestType = {
  ACCESS: 'access',
  RECTIFICATION: 'rectification',
  ERASURE: 'erasure',
  PORTABILITY: 'portability',
  RESTRICTION: 'restriction',
  OBJECTION: 'objection',
  WITHDRAW_CONSENT: 'withdraw-consent',
} as const;
export type DataSubjectRequestType =
  (typeof DataSubjectRequestType)[keyof typeof DataSubjectRequestType];

export const DataSubjectRequestStatus = {
  PENDING: 'pending',
  VERIFYING: 'verifying',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;
export type DataSubjectRequestStatus =
  (typeof DataSubjectRequestStatus)[keyof typeof DataSubjectRequestStatus];

export const BreachSeverity = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
} as const;
export type BreachSeverity = (typeof BreachSeverity)[keyof typeof BreachSeverity];

export const BreachStatus = {
  DETECTED: 'detected',
  CONTAINED: 'contained',
  INVESTIGATING: 'investigating',
  NOTIFIED_DPA: 'notified-dpa',
  NOTIFIED_USERS: 'notified-users',
  RESOLVED: 'resolved',
} as const;
export type BreachStatus = (typeof BreachStatus)[keyof typeof BreachStatus];

export const LegalAuditEventType = {
  TERMS_ACCEPTED: 'terms_accepted',
  PRIVACY_ACCEPTED: 'privacy_accepted',
  COOKIES_ACCEPTED: 'cookies_accepted',
  COOKIES_WITHDRAWN: 'cookies_withdrawn',
  DSAR_SUBMITTED: 'dsar_submitted',
  DSAR_VERIFIED: 'dsar_verified',
  DSAR_COMPLETED: 'dsar_completed',
  DSAR_REJECTED: 'dsar_rejected',
  BREACH_DETECTED: 'breach_detected',
  BREACH_NOTIFIED_DPA: 'breach_notified_dpa',
  BREACH_NOTIFIED_USERS: 'breach_notified_users',
  BREACH_RESOLVED: 'breach_resolved',
  SUBPROCESSOR_ADDED: 'subprocessor_added',
  SUBPROCESSOR_REMOVED: 'subprocessor_removed',
  SUBPROCESSOR_OBJECTION: 'subprocessor_objection',
  LEGAL_VERSION_CHANGED: 'legal_version_changed',
  DATA_EXPORTED: 'data_exported',
  DATA_DELETED: 'data_deleted',
  RECTIFICATION_REQUESTED: 'rectification_requested',
  RESTRICTION_REQUESTED: 'restriction_requested',
  OBJECTION_PROCESSED: 'objection_processed',
} as const;
export type LegalAuditEventType = (typeof LegalAuditEventType)[keyof typeof LegalAuditEventType];
