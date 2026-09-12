import { useSyncExternalStore } from "react";

// Mock phase: no backend calls. Swap these fetchers for lib/public.ts / lib/api.ts
// after the instance API is wired. Shapes mirror Prisma models + DTO contracts.

// ---- Plans ----------------------------------------------------------------

export type MockPlan = {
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

export const MOCK_PLANS: MockPlan[] = [
  { id: "pl_free", slug: "free", name: "FREE", description: "Nothing warm to hold, nothing to pay.", cpu: 0.5, ramMb: 1024, storageGb: 10, priceNgn: 0, status: "ACTIVE" },
  { id: "pl_starter", slug: "starter", name: "STARTER", description: "For websites and tiny APIs that must stay up.", cpu: 1, ramMb: 2048, storageGb: 40, priceNgn: 2500, status: "ACTIVE" },
  { id: "pl_basic", slug: "basic", name: "BASIC", description: "Bots, backends, and side projects that grew up.", cpu: 2, ramMb: 4096, storageGb: 80, priceNgn: 5000, status: "ACTIVE" },
  { id: "pl_standard", slug: "standard", name: "STANDARD", description: "Production services with headroom to breathe.", cpu: 4, ramMb: 8192, storageGb: 160, priceNgn: 10000, status: "ACTIVE" },
  { id: "pl_pro", slug: "pro", name: "PRO", description: "Our biggest box. Seats open when hardware frees up.", cpu: 8, ramMb: 16384, storageGb: 320, priceNgn: 20000, status: "LIMITED" },
];

export function planById(id: string): MockPlan | undefined {
  return MOCK_PLANS.find((p) => p.id === id);
}

export function planByName(name: string): MockPlan | undefined {
  return MOCK_PLANS.find((p) => p.name === name);
}

// ---- Instances ------------------------------------------------------------

export type MockInstance = {
  id: string;
  hostname: string;
  status: "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused";
  plan: string;
  ip: string;
  node: "node-01" | "node-02";
  region: string;
  os: string;
  createdAt: string;
  expiresAt: string;
  usage: { cpu: number; ram: number; disk: number };
};

const SEED: MockInstance[] = [
  { id: "inst_1", hostname: "prod-api-01", status: "Running", plan: "STARTER", ip: "102.89.13.22", node: "node-01", region: "Nigeria", os: "Ubuntu 24.04", createdAt: "2026-07-28T09:12:00.000Z", expiresAt: "2026-10-28T09:12:00.000Z", usage: { cpu: 42, ram: 57, disk: 38 } },
  { id: "inst_2", hostname: "blog-legacy", status: "Paused", plan: "BASIC", ip: "102.89.13.31", node: "node-02", region: "Nigeria", os: "Ubuntu 22.04", createdAt: "2026-06-11T14:40:00.000Z", expiresAt: "2026-09-11T14:40:00.000Z", usage: { cpu: 0, ram: 0, disk: 61 } },
  { id: "inst_3", hostname: "teleseek-bot", status: "Running", plan: "FREE", ip: "102.89.13.44", node: "node-02", region: "Nigeria", os: "Debian 12", createdAt: "2026-09-01T08:05:00.000Z", expiresAt: "2026-10-01T08:05:00.000Z", usage: { cpu: 12, ram: 33, disk: 14 } },
];

let instances: MockInstance[] = SEED.map((i) => ({ ...i }));
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

export function getMockInstances(): MockInstance[] {
  return instances;
}

export function subscribeMock(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useMockInstances(): MockInstance[] {
  return useSyncExternalStore(subscribeMock, getMockInstances, getMockInstances);
}

export function getMockInstance(id: string): MockInstance | undefined {
  return instances.find((i) => i.id === id);
}

export function addMockInstance(i: MockInstance): void {
  instances = [i, ...instances];
  emit();
}

export function setMockInstanceStatus(id: string, status: MockInstance["status"]): void {
  instances = instances.map((i) => (i.id === id ? { ...i, status, usage: status === "Running" ? i.usage : { cpu: 0, ram: 0, disk: i.usage.disk } } : i));
  emit();
}

export function renameMockInstance(id: string, hostname: string): void {
  instances = instances.map((i) => (i.id === id ? { ...i, hostname } : i));
  emit();
}

export function updateMockInstancePlan(id: string, name: string): void {
  instances = instances.map((i) => (i.id === id ? { ...i, plan: name } : i));
  emit();
}

export function removeMockInstance(id: string): void {
  instances = instances.filter((i) => i.id !== id);
  emit();
}

// ---- SSH keys -------------------------------------------------------------

export type MockSshKey = { id: string; name: string; fingerprint: string; addedAt: string };

export function mockFingerprint(publicKey: string): string {
  let h = 5381;
  for (const c of publicKey) h = (h * 33) ^ c.charCodeAt(0);
  const tail = publicKey.trim().split(/\s+/).pop() ?? "mock";
  return `SHA256:${tail.slice(-43)}`;
}

let sshKeys: MockSshKey[] = [
  { id: "key_mbp", name: "macbook-pro", fingerprint: "SHA256:VAb1qBkM0yB7h+YIwZ+3fT8eK2aJ9kL5QrNxG0sRvpe", addedAt: "2026-08-02T10:00:00.000Z" },
  { id: "key_codespaces", name: "github-codespaces", fingerprint: "SHA256:6aB1kQeX9tW2mNv8uJcF3sHkP4yLgCrA7dZxE5wUqTs", addedAt: "2026-08-19T16:30:00.000Z" },
];
const keyListeners = new Set<() => void>();

function emitKeys(): void {
  keyListeners.forEach((l) => l());
}

export function getMockSshKeys(): MockSshKey[] {
  return sshKeys;
}

export function subscribeMockKeys(fn: () => void): () => void {
  keyListeners.add(fn);
  return () => {
    keyListeners.delete(fn);
  };
}

export function useMockSshKeys(): MockSshKey[] {
  return useSyncExternalStore(subscribeMockKeys, getMockSshKeys, getMockSshKeys);
}

export function addMockSshKey(name: string, publicKey: string): MockSshKey {
  const key: MockSshKey = { id: `key_${Math.random().toString(36).slice(2)}`, name: name.trim(), fingerprint: mockFingerprint(publicKey), addedAt: new Date().toISOString() };
  sshKeys = [key, ...sshKeys];
  emitKeys();
  return key;
}

export function removeMockSshKey(id: string): void {
  sshKeys = sshKeys.filter((k) => k.id !== id);
  emitKeys();
}

export function sshKeyById(id: string): MockSshKey | undefined {
  return sshKeys.find((k) => k.id === id);
}

// ---- Account + billing ----------------------------------------------------

export const MOCK_ACCOUNT = { balance: 12500, monthlySpend: 7500 };

/** Set to a hostname to demo the failed-payment banner (§4.6). */
export const MOCK_GRACE: { hostname: string; daysLeft: number } | null = { hostname: "blog-legacy", daysLeft: 2 };

export type MockInvoice = { id: string; number: string; date: string; amount: number; status: "Paid" | "Due" | "Failed" };
export type MockPaymentMethod = { id: string; brand: string; last4: string; exp: string; default?: boolean };

export const MOCK_INVOICES: MockInvoice[] = [
  { id: "inv_1", number: "NC-2026-0143", date: "2026-09-01T00:00:00.000Z", amount: 7500, status: "Paid" },
  { id: "inv_2", number: "NC-2026-0121", date: "2026-08-01T00:00:00.000Z", amount: 7500, status: "Paid" },
  { id: "inv_3", number: "NC-2026-0098", date: "2026-07-28T00:00:00.000Z", amount: 2500, status: "Paid" },
];

export let mockPaymentMethods: MockPaymentMethod[] = [
  { id: "pm_1", brand: "Visa", last4: "4242", exp: "09/28", default: true },
  { id: "pm_2", brand: "Mastercard", last4: "1881", exp: "01/29" },
];

export function setMockPaymentMethods(next: MockPaymentMethod[]): void {
  mockPaymentMethods = next;
}

// ---- Usage ----------------------------------------------------------------

export const MOCK_SPEND_MONTHS: { month: string; amount: number }[] = [
  { month: "Apr", amount: 2500 },
  { month: "May", amount: 2500 },
  { month: "Jun", amount: 2500 },
  { month: "Jul", amount: 5000 },
  { month: "Aug", amount: 5000 },
  { month: "Sep", amount: 7500 },
];

// ---- API keys -------------------------------------------------------------

export type MockApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string; revoked?: boolean };

let apiKeys: MockApiKey[] = [
  { id: "api_1", name: "terraform", prefix: "ncak_m3v2x9JzQw…", createdAt: "2026-07-28T09:12:00.000Z", lastUsedAt: "2026-09-10T14:03:00.000Z" },
  { id: "api_2", name: "deploy-script", prefix: "ncak_Qw8pR2TbN…", createdAt: "2026-08-19T16:30:00.000Z", lastUsedAt: "2026-08-19T16:35:00.000Z" },
];
const apiKeyListeners = new Set<() => void>();

function emitApiKeys(): void {
  apiKeyListeners.forEach((l) => l());
}

export function getMockApiKeys(): MockApiKey[] {
  return apiKeys;
}

export function useMockApiKeys(): MockApiKey[] {
  return useSyncExternalStore((fn) => {
    apiKeyListeners.add(fn);
    return () => {
      apiKeyListeners.delete(fn);
    };
  }, getMockApiKeys, getMockApiKeys);
}

export function addMockApiKey(name: string): MockApiKey {
  const key: MockApiKey = { id: `api_${Math.random().toString(36).slice(2)}`, name: name.trim(), prefix: `ncak_${Math.random().toString(36).slice(0, 10)}…`, createdAt: new Date().toISOString(), lastUsedAt: "" };
  apiKeys = [key, ...apiKeys];
  emitApiKeys();
  return key;
}

export function revokeMockApiKey(id: string): void {
  apiKeys = apiKeys.map((k) => (k.id === id ? { ...k, revoked: true } : k));
  emitApiKeys();
}

// ---- Support tickets ------------------------------------------------------

export type SupportMessage = { author: "you" | "support"; at: string; text: string };
export type SupportTicket = { id: string; subject: string; category: string; status: "open" | "closed"; lastUpdateAt: string; messages: SupportMessage[] };

let tickets: SupportTicket[] = [
  {
    id: "t_1",
    subject: "Can I get a static public IP for prod-api-01?",
    category: "Network",
    status: "open",
    lastUpdateAt: "2026-09-09T11:20:00.000Z",
    messages: [
      { author: "you", at: "2026-09-09T09:00:00.000Z", text: "I need the IP on prod-api-01 to stop changing on rebuilds. How do I pin it?" },
      { author: "support", at: "2026-09-09T11:20:00.000Z", text: "Hi — reserved IPs are available on STANDARD and up. I can enable one for you now; it costs ₦500/mo. Shall I?" },
    ],
  },
  {
    id: "t_2",
    subject: "Invoice PDF for July",
    category: "Billing",
    status: "closed",
    lastUpdateAt: "2026-08-02T10:00:00.000Z",
    messages: [{ author: "support", at: "2026-08-02T10:00:00.000Z", text: "NC-2026-0121 is attached here. Let me know if your finance team needs anything else." }],
  },
];
const ticketListeners = new Set<() => void>();

function emitTickets(): void {
  ticketListeners.forEach((l) => l());
}

export function getMockTicket(id: string): SupportTicket | undefined {
  return tickets.find((t) => t.id === id);
}

export function useMockTickets(): SupportTicket[] {
  return useSyncExternalStore((fn) => {
    ticketListeners.add(fn);
    return () => {
      ticketListeners.delete(fn);
    };
  }, () => tickets, () => tickets);
}

export function addMockTicket(subject: string, category: string, text: string): SupportTicket {
  const ticket: SupportTicket = { id: `t_${Math.random().toString(36).slice(2)}`, subject: subject.trim(), category, status: "open", lastUpdateAt: new Date().toISOString(), messages: [{ author: "you", at: new Date().toISOString(), text: text.trim() }] };
  tickets = [ticket, ...tickets];
  emitTickets();
  return ticket;
}

export function replyMockTicket(id: string, text: string): void {
  tickets = tickets.map((t) => (t.id === id ? { ...t, status: "open", lastUpdateAt: new Date().toISOString(), messages: [...t.messages, { author: "you", at: new Date().toISOString(), text }] } : t));
  emitTickets();
}