"use client";

import posthog from "posthog-js";

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";

function tracingHostnames(): string[] {
  const hosts = new Set<string>();
  for (const raw of [process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_WS_URL]) {
    if (!raw) continue;
    try {
      hosts.add(new URL(raw).hostname);
    } catch {
      /* ignore invalid URLs */
    }
  }
  hosts.add("localhost");
  hosts.add("api.nairacloud.xyz");
  return [...hosts];
}

if (POSTHOG_KEY && typeof window !== "undefined" && !(posthog as { __loaded?: boolean }).__loaded) {
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    capture_exceptions: true,
    tracing_headers: tracingHostnames(),
    persistence: "localStorage",
    loaded: (ph) => {
      if (process.env.NODE_ENV === "development") ph.debug();
    },
  } as Parameters<typeof posthog.init>[1]);
}

export { posthog };

type EventProperties = Record<string, string | number | boolean | undefined>;

export function track(event: string, properties?: EventProperties) {
  if (typeof window === "undefined") return;
  posthog?.capture(event, properties);
}

export function identify(userId: string, traits?: EventProperties) {
  if (typeof window === "undefined") return;
  posthog?.identify(userId, traits);
}

export function reset() {
  if (typeof window === "undefined") return;
  posthog?.reset();
}

export function group(groupType: string, groupKey: string, properties?: EventProperties) {
  if (typeof window === "undefined") return;
  posthog?.group(groupType, groupKey, properties);
}

export function setPersonProperties(properties: EventProperties) {
  if (typeof window === "undefined") return;
  posthog?.people.set(properties);
}

export const events = {
  // Auth
  signUpStarted: (method: string) => track("sign_up_started", { method }),
  signUpCompleted: (method: string, userId: string) => track("sign_up_completed", { method, user_id: userId }),
  signIn: (method: string) => track("sign_in", { method }),
  signOut: () => track("sign_out"),

  // Onboarding
  onboardingStep: (step: number, stepName: string, completed: boolean) =>
    track("onboarding_step", { step, step_name: stepName, completed }),
  onboardingCompleted: () => track("onboarding_completed"),

  // Instances
  instanceCreateStarted: (planId: string) => track("instance_create_started", { plan_id: planId }),
  instanceCreated: (instanceId: string, planId: string, nodeId: string) =>
    track("instance_created", { instance_id: instanceId, plan_id: planId, node_id: nodeId }),
  instanceCreateFailed: (planId: string, error: string) =>
    track("instance_create_failed", { plan_id: planId, error }),
  instanceAction: (instanceId: string, action: "start" | "stop" | "reboot" | "rebuild" | "delete") =>
    track("instance_action", { instance_id: instanceId, action }),
  instanceConsoleOpened: (instanceId: string) => track("instance_console_opened", { instance_id: instanceId }),

  // Billing
  walletTopUpStarted: (amountNgn: number, method: string) =>
    track("wallet_topup_started", { amount_ngn: amountNgn, method }),
  walletTopUpCompleted: (amountNgn: number, reference: string) =>
    track("wallet_topup_completed", { amount_ngn: amountNgn, reference }),
  walletTopUpFailed: (amountNgn: number, error: string) =>
    track("wallet_topup_failed", { amount_ngn: amountNgn, error }),
  subscriptionCreated: (planId: string, instanceId: string) =>
    track("subscription_created", { plan_id: planId, instance_id: instanceId }),
  subscriptionCancelled: (instanceId: string) => track("subscription_cancelled", { instance_id: instanceId }),

  // Support
  ticketCreated: (ticketId: string, category: string, priority: string) =>
    track("ticket_created", { ticket_id: ticketId, category, priority }),
  ticketReplied: (ticketId: string, authorRole: "user" | "support") =>
    track("ticket_replied", { ticket_id: ticketId, author_role: authorRole }),
  ticketResolved: (ticketId: string, resolutionTimeHours: number) =>
    track("ticket_resolved", { ticket_id: ticketId, resolution_time_hours: resolutionTimeHours }),
  liveChatOpened: (provider: "intercom" | "crisp") => track("live_chat_opened", { provider }),

  // Referrals
  referralShared: (channel: string) => track("referral_shared", { channel }),
  referralSignup: (referredUserId: string) => track("referral_signup", { referred_user_id: referredUserId }),
  referralRewardClaimed: (amountNgn: number) => track("referral_reward_claimed", { amount_ngn: amountNgn }),

  // Dashboard
  dashboardViewed: (section: string) => track("dashboard_viewed", { section }),
  featureUsed: (feature: string, metadata?: EventProperties) => track("feature_used", { feature, ...metadata }),
};

export function usePostHog() {
  return { track, identify, reset, group, setPersonProperties, events };
}