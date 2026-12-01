import type { NavScope, NavSection } from "@/lib/navigation/types";

/**
 * nairacloud's navigation — the single source for the sidebar, mobile menu, breadcrumbs and the
 * command palette. Names stay technical; add a link here and it appears everywhere.
 *
 * Route map (all under /dashboard):
 *   /               Overview — your instances
 *   /instances      All instances
 *   /instances/[id] One instance
 *   /instances/new  Create instance
 *   /migrations     Migrate an existing server
 *   /plans          Available plans
 *   /ssh-keys       SSH keys
 *   /api-keys       API keys
 *   /billing        Wallet & billing
 *   /billing/subscriptions Subscriptions
 *   /billing/invoices Invoices
 *   /support        Support tickets
 *   /support/[id]   Ticket detail
 *   /referrals      Referral program
 *   /settings       Account settings
 *   /usage          Usage & summary
 */

const backToDashboard = { label: "Back to dashboard", href: "/dashboard" };

const workspace: NavScope = {
  id: "workspace",
  match: "/dashboard",
  sections: [
    {
      id: "workspace",
      items: [
        {
          id: "overview",
          label: "Overview",
          href: "/dashboard",
          icon: "home",
          match: "exact",
          keywords: ["home", "dashboard", "instances"],
        },
        {
          id: "instances",
          label: "Instances",
          href: "/dashboard/instances",
          icon: "terminal",
          keywords: ["vps", "servers", "instances"],
        },
        {
          id: "migrations",
          label: "Migrations",
          href: "/dashboard/migrations",
          icon: "network",
          keywords: ["migrate", "move", "import", "server"],
        },
        {
          id: "ssh-keys",
          label: "SSH keys",
          href: "/dashboard/ssh-keys",
          icon: "key-round",
          keywords: ["ssh", "access", "keys"],
        },
        {
          id: "api-keys",
          label: "API keys",
          href: "/dashboard/api-keys",
          icon: "plug",
          keywords: ["api", "tokens", "credentials"],
        },
        {
          id: "billing",
          label: "Billing",
          href: "/dashboard/billing",
          icon: "folder",
          keywords: ["wallet", "payments", "ngn"],
        },
        {
          id: "support",
          label: "Support",
          href: "/dashboard/support",
          icon: "help",
          keywords: ["tickets", "help"],
        },
        {
          id: "referrals",
          label: "Referrals",
          href: "/dashboard/referrals",
          icon: "users",
          keywords: ["referral", "invite", "earn"],
        },
        {
          id: "usage",
          label: "Usage",
          href: "/dashboard/usage",
          icon: "gauge",
          keywords: ["usage", "summary", "health"],
        },
        {
          id: "settings",
          label: "Settings",
          href: "/dashboard/settings",
          icon: "settings",
          keywords: ["account", "profile"],
        },
      ],
    },
  ],
};

const buildDeploy: NavScope = {
  id: "projects",
  match: "/dashboard/projects",
  sections: [
    {
      id: "build-deploy",
      items: [
        {
          id: "projects",
          label: "Projects",
          href: "/dashboard/projects",
          icon: "git-branch",
          match: "exact",
          keywords: ["project", "deploy", "app", "repository", "build"],
        },
        {
          id: "deployments",
          label: "Deployments",
          href: "/dashboard/deployments",
          icon: "rocket",
          activeFor: ["/dashboard/deployments"],
          keywords: ["deploy", "release", "rollback", "build logs"],
        },
      ],
    },
  ],
};

const deploymentsScope: NavScope = {
  id: "deployments",
  match: "/dashboard/deployments",
  sections: [
    {
      id: "build-deploy",
      items: [
        {
          id: "projects",
          label: "Projects",
          href: "/dashboard/projects",
          icon: "git-branch",
          keywords: ["project", "deploy", "app", "repository", "build"],
        },
        {
          id: "deployments",
          label: "Deployments",
          href: "/dashboard/deployments",
          icon: "rocket",
          match: "exact",
          keywords: ["deploy", "release", "rollback", "build logs"],
        },
      ],
    },
  ],
};

const settings: NavScope = {
  id: "settings",
  match: "/dashboard/settings",
  title: "Settings",
  back: backToDashboard,
  sections: [
    {
      id: "settings",
      items: [
        {
          id: "settings-general",
          label: "General",
          href: "/dashboard/settings",
          icon: "user",
          match: "exact",
          keywords: ["profile", "name", "email"],
        },
        {
          id: "settings-workspaces",
          label: "Workspaces",
          href: "/dashboard/settings/workspaces",
          icon: "users",
          keywords: ["organization", "team", "projects"],
        },
        {
          id: "settings-delete",
          label: "Delete account",
          href: "/dashboard/settings/delete",
          icon: "trash",
          keywords: ["danger", "remove"],
        },
      ],
    },
  ],
};

/** Every scope. The most specific `match` for the current path wins. */
export const navigationScopes: readonly NavScope[] = [
  workspace,
  buildDeploy,
  deploymentsScope,
  settings,
];

/** Help, docs and feedback — pinned to the bottom of the sidebar in every scope. */
export const footerNavigation: readonly NavSection[] = [
  {
    id: "help",
    items: [
      {
        id: "docs",
        label: "Documentation",
        href: "/docs",
        icon: "book",
        keywords: ["docs", "guides", "documentation"],
      },
      {
        id: "support",
        label: "Help & support",
        href: "/contact",
        icon: "help",
        keywords: ["contact", "support"],
      },
    ],
  },
];
