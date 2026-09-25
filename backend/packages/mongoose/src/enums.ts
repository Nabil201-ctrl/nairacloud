export const Role = {
  CUSTOMER: 'CUSTOMER',
  ADMIN: 'ADMIN',
  SUPPORT: 'SUPPORT',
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