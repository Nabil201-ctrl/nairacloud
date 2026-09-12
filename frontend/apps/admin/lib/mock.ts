import { useSyncExternalStore } from "react";

// Admin mock phase: no backend calls. Mirrors the backend/admin DTO shapes.
// Every mutator appends an audit entry so the Audit Logs page stays alive.

export type NodeStatus = "ONLINE" | "DEGRADED" | "DRAINING" | "OFFLINE" | "MAINTENANCE";

export type AdminNode = {
  id: string;
  name: string;
  status: NodeStatus;
  region: string;
  ip: string;
  kernel: string;
  agentVersion: string;
  cpuPct: number;
  ramPct: number;
  diskPct: number;
  instanceCount: number;
  uptimeDays: number;
  lastHeartbeat: string;
};

export type MockInstanceStatus = "Running" | "Stopped" | "Error" | "Suspended" | "Creating";

export type AdminInstance = {
  id: string;
  hostname: string;
  ownerId: string;
  plan: string;
  status: MockInstanceStatus;
  ip: string;
  nodeId: string;
  os: string;
  createdAt: string;
  usage: { cpu: number; ram: number; disk: number };
};

export type CustomerStatus = "active" | "past_due" | "suspended";

export type AdminCustomer = {
  id: string;
  name: string;
  email: string;
  status: CustomerStatus;
  joinedAt: string;
  lastLoginAt: string;
  instanceCount: number;
  mrrNgn: number;
  openTickets: number;
};

export type AdminPlan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  priceNgn: number;
  status: "ACTIVE" | "LIMITED" | "DISABLED";
};

export type PaymentStatus = "Success" | "Failed" | "Pending";

export type AdminPayment = {
  id: string;
  reference: string;
  customerId: string;
  amount: number;
  status: PaymentStatus;
  channel: string;
  webhookAt: string;
};

export type SubscriptionStatus = "Active" | "Grace" | "Suspended" | "Cancelled";

export type AdminSubscription = {
  id: string;
  customerId: string;
  hostname: string;
  plan: string;
  status: SubscriptionStatus;
  priceNgn: number;
  startedAt: string;
  nextBillingAt: string;
};

export type NodeUsagePoint = { month: string; cpuAlloc: number; ramAlloc: number; instances: number };

export type IncidentStatus = "Open" | "Investigating" | "Resolved";
export type IncidentComponent = "control-plane" | "api" | "payments" | "compute" | "networking" | "dashboard";

export type AdminIncident = {
  id: string;
  title: string;
  status: IncidentStatus;
  component: IncidentComponent;
  severity: "low" | "medium" | "high";
  createdAt: string;
  updatedAt: string;
  summary: string;
};

export type AbuseStatus = "open" | "reviewed" | "suspended";

export type AbuseFlag = {
  id: string;
  kind: "instance" | "account";
  targetLabel: string;
  customerId: string;
  severity: "low" | "medium" | "high";
  status: AbuseStatus;
  flaggedAt: string;
  evidence: string;
};

export type AuditEntry = { id: string; at: string; actor: string; action: string; target: string; ip: string };

export type AdminSettings = {
  maintenanceBanner: boolean;
  maintenanceMessage: string;
  freeTierSignup: boolean;
  capacityReservePct: number;
};

// ---- Seed data ------------------------------------------------------------

export const PLANS: AdminPlan[] = [
  { id: "pl_free", slug: "free", name: "FREE", description: "Nothing warm to hold, nothing to pay.", cpu: 0.5, ramMb: 1024, storageGb: 10, priceNgn: 0, status: "ACTIVE" },
  { id: "pl_starter", slug: "starter", name: "STARTER", description: "For websites and tiny APIs that must stay up.", cpu: 1, ramMb: 2048, storageGb: 40, priceNgn: 2500, status: "ACTIVE" },
  { id: "pl_basic", slug: "basic", name: "BASIC", description: "Bots, backends, and side projects that grew up.", cpu: 2, ramMb: 4096, storageGb: 80, priceNgn: 5000, status: "ACTIVE" },
  { id: "pl_standard", slug: "standard", name: "STANDARD", description: "Production services with headroom to breathe.", cpu: 4, ramMb: 8192, storageGb: 160, priceNgn: 10000, status: "ACTIVE" },
  { id: "pl_pro", slug: "pro", name: "PRO", description: "Our biggest box. Seats open when hardware frees up.", cpu: 8, ramMb: 16384, storageGb: 320, priceNgn: 20000, status: "LIMITED" },
];

let nodes: AdminNode[] = [
  { id: "node-01", name: "NODE-01", status: "ONLINE", region: "Lagos", ip: "102.89.13.0/24", kernel: "6.8.0-45-generic", agentVersion: "v0.9.4", cpuPct: 34, ramPct: 58, diskPct: 47, instanceCount: 7, uptimeDays: 61, lastHeartbeat: "2026-09-12T08:59:00.000Z" },
  { id: "node-02", name: "NODE-02", status: "DEGRADED", region: "Lagos", ip: "102.89.13.128/25", kernel: "6.8.0-45-generic", agentVersion: "v0.9.3", cpuPct: 12, ramPct: 88, diskPct: 64, instanceCount: 5, uptimeDays: 12, lastHeartbeat: "2026-09-12T08:58:40.000Z" },
];

let customers: AdminCustomer[] = [
  { id: "c_ada", name: "Ada Okafor", email: "ada@televerse.ng", status: "active", joinedAt: "2026-03-14T10:00:00.000Z", lastLoginAt: "2026-09-11T22:14:00.000Z", instanceCount: 3, mrrNgn: 12500, openTickets: 1 },
  { id: "c_tunde", name: "Tunde Bakare", email: "tunde@scrowd.app", status: "active", joinedAt: "2026-06-02T09:40:00.000Z", lastLoginAt: "2026-09-10T11:05:00.000Z", instanceCount: 1, mrrNgn: 0, openTickets: 0 },
  { id: "c_emeka", name: "Emeka Nwosu", email: "emeka@naijabuilds.dev", status: "suspended", joinedAt: "2026-04-20T13:30:00.000Z", lastLoginAt: "2026-08-30T02:11:00.000Z", instanceCount: 1, mrrNgn: 0, openTickets: 0 },
  { id: "c_chiamaka", name: "Chiamaka Eze", email: "chiamaka@lata.app", status: "active", joinedAt: "2026-01-05T08:00:00.000Z", lastLoginAt: "2026-09-12T07:48:00.000Z", instanceCount: 3, mrrNgn: 17500, openTickets: 1 },
  { id: "c_fatima", name: "Fatima Bello", email: "fatima@reefpay.ng", status: "past_due", joinedAt: "2026-05-11T12:20:00.000Z", lastLoginAt: "2026-09-06T16:33:00.000Z", instanceCount: 2, mrrNgn: 5000, openTickets: 1 },
  { id: "c_daniel", name: "Daniel Ojo", email: "daniel@gridlock.io", status: "active", joinedAt: "2026-08-23T18:45:00.000Z", lastLoginAt: "2026-09-12T06:19:00.000Z", instanceCount: 2, mrrNgn: 2500, openTickets: 0 },
];

let instances: AdminInstance[] = [
  { id: "inst_p1", hostname: "prod-api-01", ownerId: "c_ada", plan: "STARTER", status: "Running", ip: "102.89.13.22", nodeId: "node-01", os: "Ubuntu 24.04", createdAt: "2026-07-28T09:12:00.000Z", usage: { cpu: 42, ram: 57, disk: 38 } },
  { id: "inst_p2", hostname: "staging-api-01", ownerId: "c_ada", plan: "STANDARD", status: "Running", ip: "102.89.13.23", nodeId: "node-01", os: "Ubuntu 24.04", createdAt: "2026-08-05T15:00:00.000Z", usage: { cpu: 18, ram: 34, disk: 22 } },
  { id: "inst_p3", hostname: "neon-cli-build", ownerId: "c_ada", plan: "FREE", status: "Creating", ip: "—", nodeId: "node-01", os: "Ubuntu 24.04", createdAt: "2026-09-12T08:50:00.000Z", usage: { cpu: 0, ram: 0, disk: 0 } },
  { id: "inst_s1", hostname: "teleseek-bot", ownerId: "c_tunde", plan: "FREE", status: "Running", ip: "102.89.13.44", nodeId: "node-02", os: "Debian 12", createdAt: "2026-09-01T08:05:00.000Z", usage: { cpu: 12, ram: 33, disk: 14 } },
  { id: "inst_e1", hostname: "crypto-prospector", ownerId: "c_emeka", plan: "FREE", status: "Suspended", ip: "102.89.13.50", nodeId: "node-02", os: "Ubuntu 22.04", createdAt: "2026-08-30T04:20:00.000Z", usage: { cpu: 2, ram: 9, disk: 4 } },
  { id: "inst_c1", hostname: "campaign-api", ownerId: "c_chiamaka", plan: "STARTER", status: "Running", ip: "102.89.13.11", nodeId: "node-01", os: "Ubuntu 24.04", createdAt: "2026-01-14T10:30:00.000Z", usage: { cpu: 61, ram: 49, disk: 71 } },
  { id: "inst_c2", hostname: "campaign-worker", ownerId: "c_chiamaka", plan: "BASIC", status: "Running", ip: "102.89.13.12", nodeId: "node-01", os: "Debian 12", createdAt: "2026-06-20T11:15:00.000Z", usage: { cpu: 84, ram: 72, disk: 63 } },
  { id: "inst_c3", hostname: "campaign-db", ownerId: "c_chiamaka", plan: "STANDARD", status: "Running", ip: "102.89.13.13", nodeId: "node-01", os: "Ubuntu 24.04", createdAt: "2026-02-08T17:40:00.000Z", usage: { cpu: 7, ram: 55, disk: 58 } },
  { id: "inst_f1", hostname: "payments-gw", ownerId: "c_fatima", plan: "STARTER", status: "Running", ip: "102.89.13.60", nodeId: "node-02", os: "Ubuntu 22.04", createdAt: "2026-06-15T09:00:00.000Z", usage: { cpu: 23, ram: 47, disk: 35 } },
  { id: "inst_f2", hostname: "ledger-02", ownerId: "c_fatima", plan: "STARTER", status: "Stopped", ip: "102.89.13.61", nodeId: "node-02", os: "Ubuntu 22.04", createdAt: "2026-07-01T14:10:00.000Z", usage: { cpu: 0, ram: 0, disk: 52 } },
  { id: "inst_d1", hostname: "gridlock-cdn", ownerId: "c_daniel", plan: "STARTER", status: "Running", ip: "102.89.13.70", nodeId: "node-01", os: "Almalinux 9", createdAt: "2026-08-24T19:30:00.000Z", usage: { cpu: 31, ram: 28, disk: 19 } },
  { id: "inst_d2", hostname: "gridlock-worker", ownerId: "c_daniel", plan: "BASIC", status: "Error", ip: "102.89.13.71", nodeId: "node-02", os: "Ubuntu 24.04", createdAt: "2026-09-05T07:25:00.000Z", usage: { cpu: 0, ram: 90, disk: 66 } },
];

let payments: AdminPayment[] = [
  { id: "pay_1", reference: "ps_g7k2x9m4", customerId: "c_ada", amount: 12500, status: "Success", channel: "card", webhookAt: "2026-09-01T02:04:11.000Z" },
  { id: "pay_2", reference: "ps_m3p8q1d6", customerId: "c_chiamaka", amount: 17500, status: "Success", channel: "card", webhookAt: "2026-09-01T02:11:40.000Z" },
  { id: "pay_3", reference: "ps_a4r6t2f8", customerId: "c_tunde", amount: 0, status: "Success", channel: "card", webhookAt: "2026-09-01T02:20:03.000Z" },
  { id: "pay_4", reference: "ps_e9w5z0c3", customerId: "c_fatima", amount: 5000, status: "Failed", channel: "card", webhookAt: "2026-09-02T08:33:55.000Z" },
  { id: "pay_5", reference: "ps_r2b7n8v1", customerId: "c_daniel", amount: 2500, status: "Success", channel: "transfer", webhookAt: "2026-08-25T21:49:22.000Z" },
  { id: "pay_6", reference: "ps_h6j3c4l9", customerId: "c_ada", amount: 12500, status: "Success", channel: "card", webhookAt: "2026-08-01T02:05:09.000Z" },
  { id: "pay_7", reference: "ps_k1d9v5x7", customerId: "c_emeka", amount: 0, status: "Success", channel: "card", webhookAt: "2026-08-01T02:30:44.000Z" },
  { id: "pay_8", reference: "ps_p4f8m2g0", customerId: "c_chiamaka", amount: 17500, status: "Success", channel: "card", webhookAt: "2026-08-01T02:12:17.000Z" },
  { id: "pay_9", reference: "ps_t0s6e3n5", customerId: "c_fatima", amount: 10000, status: "Success", channel: "card", webhookAt: "2026-08-01T02:45:51.000Z" },
  { id: "pay_10", reference: "ps_y5c2n6k8", customerId: "c_ada", amount: 12500, status: "Pending", channel: "card", webhookAt: "2026-09-12T08:40:00.000Z" },
];

let subscriptions: AdminSubscription[] = [
  { id: "sub_1", customerId: "c_ada", hostname: "prod-api-01", plan: "STARTER", status: "Active", priceNgn: 2500, startedAt: "2026-07-28T09:12:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_2", customerId: "c_ada", hostname: "staging-api-01", plan: "STANDARD", status: "Active", priceNgn: 10000, startedAt: "2026-08-05T15:00:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_3", customerId: "c_tunde", hostname: "teleseek-bot", plan: "FREE", status: "Active", priceNgn: 0, startedAt: "2026-09-01T08:05:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_4", customerId: "c_emeka", hostname: "crypto-prospector", plan: "FREE", status: "Suspended", priceNgn: 0, startedAt: "2026-08-30T04:20:00.000Z", nextBillingAt: "-" },
  { id: "sub_5", customerId: "c_chiamaka", hostname: "campaign-api", plan: "STARTER", status: "Active", priceNgn: 2500, startedAt: "2026-01-14T10:30:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_6", customerId: "c_chiamaka", hostname: "campaign-worker", plan: "BASIC", status: "Active", priceNgn: 5000, startedAt: "2026-06-20T11:15:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_7", customerId: "c_chiamaka", hostname: "campaign-db", plan: "STANDARD", status: "Active", priceNgn: 10000, startedAt: "2026-02-08T17:40:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_8", customerId: "c_fatima", hostname: "payments-gw", plan: "STARTER", status: "Grace", priceNgn: 2500, startedAt: "2026-06-15T09:00:00.000Z", nextBillingAt: "2026-09-02T00:00:00.000Z" },
  { id: "sub_9", customerId: "c_fatima", hostname: "ledger-02", plan: "STARTER", status: "Cancelled", priceNgn: 2500, startedAt: "2026-07-01T14:10:00.000Z", nextBillingAt: "-" },
  { id: "sub_10", customerId: "c_daniel", hostname: "gridlock-cdn", plan: "STARTER", status: "Active", priceNgn: 2500, startedAt: "2026-08-24T19:30:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
  { id: "sub_11", customerId: "c_daniel", hostname: "gridlock-worker", plan: "BASIC", status: "Active", priceNgn: 5000, startedAt: "2026-09-05T07:25:00.000Z", nextBillingAt: "2026-10-01T00:00:00.000Z" },
];

export type AdminTicket = { id: string; customerId: string; subject: string; status: "open" | "closed"; updatedAt: string };

let tickets: AdminTicket[] = [
  { id: "t_1", customerId: "c_fatima", subject: "Card declined on renewal — want to switch to transfer", status: "open", updatedAt: "2026-09-02T08:40:00.000Z" },
  { id: "t_2", customerId: "c_ada", subject: "Reserved public IP for prod-api-01", status: "open", updatedAt: "2026-09-09T11:20:00.000Z" },
  { id: "t_3", customerId: "c_chiamaka", subject: "Worker CPU throttling during campaigns", status: "open", updatedAt: "2026-08-28T14:12:00.000Z" },
  { id: "t_4", customerId: "c_ada", subject: "Invoice NC-2026-0121 for finance", status: "closed", updatedAt: "2026-08-02T10:00:00.000Z" },
];

const USAGE_BY_NODE: Record<string, NodeUsagePoint[]> = {
  "node-01": [
    { month: "Apr", cpuAlloc: 38, ramAlloc: 44, instances: 4 },
    { month: "May", cpuAlloc: 42, ramAlloc: 46, instances: 4 },
    { month: "Jun", cpuAlloc: 51, ramAlloc: 49, instances: 5 },
    { month: "Jul", cpuAlloc: 56, ramAlloc: 53, instances: 6 },
    { month: "Aug", cpuAlloc: 60, ramAlloc: 55, instances: 6 },
    { month: "Sep", cpuAlloc: 66, ramAlloc: 58, instances: 7 },
  ],
  "node-02": [
    { month: "Apr", cpuAlloc: 24, ramAlloc: 61, instances: 3 },
    { month: "May", cpuAlloc: 26, ramAlloc: 65, instances: 3 },
    { month: "Jun", cpuAlloc: 31, ramAlloc: 70, instances: 4 },
    { month: "Jul", cpuAlloc: 37, ramAlloc: 76, instances: 4 },
    { month: "Aug", cpuAlloc: 44, ramAlloc: 82, instances: 5 },
    { month: "Sep", cpuAlloc: 52, ramAlloc: 88, instances: 5 },
  ],
};

let incidents: AdminIncident[] = [
  { id: "inc_1", title: "node-02 memory pressure", status: "Investigating", component: "compute", severity: "high", createdAt: "2026-09-12T06:10:00.000Z", updatedAt: "2026-09-12T08:30:00.000Z", summary: "RSS climbing on node-02, three tenants near the soft limit, swap starting on one instance." },
  { id: "inc_2", title: "Paystack webhook delay", status: "Investigating", component: "payments", severity: "medium", createdAt: "2026-09-12T07:55:00.000Z", updatedAt: "2026-09-12T08:40:00.000Z", summary: "Payment notifications delayed ~40 minutes. Queue is draining, no refunds owed." },
  { id: "inc_3", title: "Provisioning API timeout", status: "Resolved", component: "control-plane", severity: "medium", createdAt: "2026-08-30T03:12:00.000Z", updatedAt: "2026-08-30T03:48:00.000Z", summary: "60-second spike at 03:12 WAT during backup window. Retried jobs completed." },
];

let abuseFlags: AbuseFlag[] = [
  { id: "ab_1", kind: "instance", targetLabel: "crypto-prospector", customerId: "c_emeka", severity: "high", status: "open", flaggedAt: "2026-09-11T23:05:00.000Z", evidence: "Sustained max-CPU on all cores 6h/day for 3 days; hash-pattern matches xmr-stak." },
  { id: "ab_2", kind: "account", targetLabel: "Emeka Nwosu · naijabuilds.dev", customerId: "c_emeka", severity: "medium", status: "open", flaggedAt: "2026-04-20T13:35:00.000Z", evidence: "Repeated failed card attempts during signup; source IP matches a known Tor exit." },
  { id: "ab_3", kind: "instance", targetLabel: "campaign-worker", customerId: "c_chiamaka", severity: "low", status: "reviewed", flaggedAt: "2026-08-14T02:20:00.000Z", evidence: "Outbound port 25 burst flagged. Verified false positive — bulk mail relays through an upstream SES provider." },
];

let auditLog: AuditEntry[] = [
  { id: "au_1", at: "2026-09-12T08:02:00.000Z", actor: "ops@nairacloud.com", action: "admin.login", target: "session", ip: "197.210.44.7" },
  { id: "au_2", at: "2026-09-12T06:15:00.000Z", actor: "ops@nairacloud.com", action: "admin.incident.open", target: "node-02 memory pressure", ip: "197.210.44.7" },
  { id: "au_3", at: "2026-09-11T23:10:00.000Z", actor: "system", action: "abuse.detect", target: "crypto-prospector", ip: "-" },
  { id: "au_4", at: "2026-09-11T17:40:00.000Z", actor: "ops@nairacloud.com", action: "admin.abuse.suspend", target: "crypto-prospector", ip: "197.210.44.7" },
  { id: "au_5", at: "2026-09-10T14:22:00.000Z", actor: "ops@nairacloud.com", action: "admin.payment.retry_webhook", target: "ps_g7k2x9m4", ip: "197.210.44.7" },
  { id: "au_6", at: "2026-09-08T09:05:00.000Z", actor: "ops@nairacloud.com", action: "admin.instance.resume", target: "gridlock-worker", ip: "197.210.44.7" },
  { id: "au_7", at: "2026-09-05T07:26:00.000Z", actor: "ops@nairacloud.com", action: "admin.plan.update", target: "PRO · LIMITED", ip: "197.210.44.7" },
  { id: "au_8", at: "2026-08-30T03:40:00.000Z", actor: "ops@nairacloud.com", action: "admin.settings.maintenance_mode", target: "off", ip: "197.210.44.7" },
  { id: "au_9", at: "2026-08-25T22:10:00.000Z", actor: "ops@nairacloud.com", action: "admin.customer.suspend", target: "Emeka Nwosu", ip: "197.210.44.7" },
  { id: "au_10", at: "2026-08-14T02:25:00.000Z", actor: "ops@nairacloud.com", action: "admin.abuse.dismiss", target: "campaign-worker", ip: "197.210.44.7" },
];

let settings: AdminSettings = { maintenanceBanner: false, maintenanceMessage: "", freeTierSignup: true, capacityReservePct: 10 };

// ---- Store plumbing -------------------------------------------------------

const listeners = new Set<() => void>();
function emit(): void {
  listeners.forEach((l) => l());
}
function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// getSnapshot must return a stable reference that only changes via the
// mutators below (which reassign the module `let`), or React loops forever.

export function useNodes(): AdminNode[] {
  return useSyncExternalStore(subscribe, () => nodes, () => nodes);
}
export function useCustomers(): AdminCustomer[] {
  return useSyncExternalStore(subscribe, () => customers, () => customers);
}
export function useInstances(): AdminInstance[] {
  return useSyncExternalStore(subscribe, () => instances, () => instances);
}
export function usePayments(): AdminPayment[] {
  return useSyncExternalStore(subscribe, () => payments, () => payments);
}
export function useSubscriptions(): AdminSubscription[] {
  return useSyncExternalStore(subscribe, () => subscriptions, () => subscriptions);
}
export function useIncidents(): AdminIncident[] {
  return useSyncExternalStore(subscribe, () => incidents, () => incidents);
}
export function useAbuseFlags(): AbuseFlag[] {
  return useSyncExternalStore(subscribe, () => abuseFlags, () => abuseFlags);
}
export function useAuditLog(): AuditEntry[] {
  return useSyncExternalStore(subscribe, () => auditLog, () => auditLog);
}
export function useTickets(): AdminTicket[] {
  return useSyncExternalStore(subscribe, () => tickets, () => tickets);
}
export function useSettings(): AdminSettings {
  return useSyncExternalStore(subscribe, () => settings, () => settings);
}

export const ADMIN_EMAIL = "ops@nairacloud.com";
const nowIso = () => new Date().toISOString();

function logAudit(action: string, target: string, actor = ADMIN_EMAIL): void {
  auditLog = [{ id: `au_${Math.random().toString(36).slice(2)}`, at: nowIso(), actor, action, target, ip: "197.210.44.7" }, ...auditLog];
  emit();
}

// ---- Nodes ----------------------------------------------------------------

export function setNodeStatus(id: string, status: NodeStatus): void {
  const node = nodes.find((n) => n.id === id);
  nodes = nodes.map((n) => (n.id === id ? { ...n, status, lastHeartbeat: nowIso() } : n));
  emit();
  logAudit(`admin.node.${status === "DRAINING" ? "drain" : status === "MAINTENANCE" ? "maintenance" : status === "OFFLINE" ? "offline" : "online"}`, `${node?.name ?? id} · ${status}`);
}

export function restartNodeAgent(id: string): void {
  const node = nodes.find((n) => n.id === id);
  nodes = nodes.map((n) => (n.id === id ? { ...n, status: n.status === "MAINTENANCE" || n.status === "DRAINING" ? n.status : "ONLINE", agentVersion: n.agentVersion, lastHeartbeat: nowIso() } : n));
  emit();
  logAudit("admin.node.restart_agent", `${node?.name ?? id}`);
}

// ---- Instances ------------------------------------------------------------

export function setInstanceStatus(id: string, status: MockInstanceStatus): void {
  const inst = instances.find((i) => i.id === id);
  instances = instances.map((i) => (i.id === id ? { ...i, status, usage: status === "Running" ? i.usage : { cpu: 0, ram: 0, disk: i.usage.disk } } : i));
  emit();
  logAudit(`admin.instance.${status.toLowerCase()}`, inst?.hostname ?? id);
}

export function moveInstance(id: string, nodeId: string): void {
  const inst = instances.find((i) => i.id === id);
  instances = instances.map((i) => (i.id === id ? { ...i, nodeId } : i));
  emit();
  logAudit("admin.instance.move", `${inst?.hostname ?? id} → ${nodeId}`);
}

export function deleteInstance(id: string): void {
  const inst = instances.find((i) => i.id === id);
  instances = instances.filter((i) => i.id !== id);
  emit();
  logAudit("admin.instance.delete", inst?.hostname ?? id);
}

// ---- Customers ------------------------------------------------------------

export function setCustomerStatus(id: string, status: CustomerStatus): void {
  const c = customers.find((x) => x.id === id);
  customers = customers.map((x) => (x.id === id ? { ...x, status } : x));
  emit();
  logAudit(`admin.customer.${status === "suspended" ? "suspend" : status === "active" ? "reinstate" : "flag_past_due"}`, c?.name ?? id);
}

// ---- Plans ----------------------------------------------------------------

export function updatePlan(id: string, patch: Partial<Pick<AdminPlan, "priceNgn" | "cpu" | "ramMb" | "storageGb" | "status">>): void {
  const p = PLANS.find((x) => x.id === id);
  const merged = PLANS.map((x) => (x.id === id ? { ...x, ...patch } : x));
  PLANS.length = 0;
  PLANS.push(...merged);
  emit();
  logAudit("admin.plan.update", `${p?.name ?? id}${patch.status ? " · " + patch.status : ""}`);
}

// ---- Payments -------------------------------------------------------------

export function retryPaymentWebhook(id: string): void {
  const pay = payments.find((p) => p.id === id);
  payments = payments.map((p) => (p.id === id ? { ...p, status: p.status === "Pending" ? "Success" : p.status === "Failed" ? "Success" : p.status, webhookAt: nowIso() } : p));
  emit();
  logAudit("admin.payment.retry_webhook", pay?.reference ?? id);
}

// ---- Incidents ------------------------------------------------------------

export function addIncident(title: string, component: IncidentComponent, severity: AdminIncident["severity"], summary: string): void {
  incidents = [{ id: `inc_${Math.random().toString(36).slice(2)}`, title, status: "Open", component, severity, createdAt: nowIso(), updatedAt: nowIso(), summary }, ...incidents];
  emit();
  logAudit("admin.incident.open", title);
}

export function resolveIncident(id: string): void {
  const inc = incidents.find((x) => x.id === id);
  incidents = incidents.map((x) => (x.id === id ? { ...x, status: "Resolved", updatedAt: nowIso() } : x));
  emit();
  logAudit("admin.incident.resolve", inc?.title ?? id);
}

// ---- Abuse ----------------------------------------------------------------

export function setAbuseStatus(id: string, status: AbuseStatus): void {
  const flag = abuseFlags.find((a) => a.id === id);
  abuseFlags = abuseFlags.map((a) => (a.id === id ? { ...a, status } : a));
  emit();
  if (status === "suspended") logAudit("admin.abuse.suspend", flag?.targetLabel ?? id);
  if (status === "reviewed") logAudit("admin.abuse.dismiss", flag?.targetLabel ?? id);
  if (status === "open") logAudit("admin.abuse.escalate", flag?.targetLabel ?? id);
}

// ---- Settings -------------------------------------------------------------

export function updateSettings(patch: Partial<AdminSettings>): void {
  settings = { ...settings, ...patch };
  emit();
  const key = Object.keys(patch)[0];
  logAudit("admin.settings.update", `${key} = ${String(Object.values(patch)[0])}`);
}

// ---- Derived --------------------------------------------------------------

export function planById(slug: string): AdminPlan | undefined {
  return PLANS.find((p) => p.slug === slug);
}
export function nodeById(id: string): AdminNode | undefined {
  return nodes.find((n) => n.id === id);
}
export function customerById(id: string): AdminCustomer | undefined {
  return customers.find((c) => c.id === id);
}
export function instanceById(id: string): AdminInstance | undefined {
  return instances.find((i) => i.id === id);
}
export function instancesOnNode(nodeId: string): AdminInstance[] {
  return instances.filter((i) => i.nodeId === nodeId);
}
export function instancesForCustomer(customerId: string): AdminInstance[] {
  return instances.filter((i) => i.ownerId === customerId);
}
export function paymentsForCustomer(customerId: string): AdminPayment[] {
  return payments.filter((p) => p.customerId === customerId);
}
export function subscriptionsForCustomer(customerId: string): AdminSubscription[] {
  return subscriptions.filter((s) => s.customerId === customerId);
}
export function ticketsForCustomer(customerId: string): AdminTicket[] {
  return tickets.filter((t) => t.customerId === customerId);
}
export function usageForNode(nodeId: string): NodeUsagePoint[] {
  return USAGE_BY_NODE[nodeId] ?? [];
}
export function totalCapacityPct(): number {
  const alloc = instances.reduce((a, i) => a + (i.usage.cpu || 0), 0);
  const total = nodes.reduce((a, n) => a + 100, 0);
  return Math.min(100, Math.round((alloc / Math.max(total, 1)) * 100));
}
export function mrrNgn(): number {
  return customers.reduce((a, c) => a + c.mrrNgn, 0);
}
export function activeInstanceCount(): number {
  return instances.filter((i) => i.status === "Running" || i.status === "Creating").length;
}

export function exportAuditCsv(): void {
  const head = "at,actor,action,target,ip";
  const rows = auditLog.map((e) => [e.at, e.actor, e.action, e.target, e.ip].map((v) => `"${v}"`).join(","));
  const blob = new Blob([[head, ...rows].join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nairacloud-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" });
}
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { day: "2-digit", month: "short" }) + " · " + new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}