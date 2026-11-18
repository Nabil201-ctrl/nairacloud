/**
 * Homepage section copy. Section titles for Instances, Plans, Billing and Support are the brand
 * lines — everything else stays plain and technical.
 */

export const homeCopy = {
  hero: {
    announcement: {
      label: "NairaCloud — Build, deploy and run your apps on one lightweight developer cloud.",
      cta: "Create an instance",
      href: "/dashboard/instances/new",
    },
    headline: "Build, deploy and run your apps on one lightweight developer cloud.",
    description:
      "Linux instances priced in naira — or migrate a server you already run. Pay with Paystack, SSH in, attach a domain.",
    points: ["Ship fast", "Migrate in", "NGN billing"],
  },
  migration: {
    eyebrow: "Migration",
    title: "Move off your old server.",
    description:
      "Move supported applications and databases from an existing Linux server. Confirm the host key, review compatibility, then cut over when you are ready. We do not change DNS or stop your source until you say so.",
  },
  plans: {
    eyebrow: "Simple, predictable pricing",
  },
  console: {
    eyebrow: "Instance",
    title: "From creation to *Running.*",
    description:
      "Every instance moves through explicit states, with health metrics, console access and power actions alongside.",
  },
  /** The case for nairacloud over a big cloud — DRAFT, to be agreed with product. */
  why: {
    eyebrow: "Why nairacloud",
    title: "A cloud that stays *out of your way.*",
    description:
      "Big clouds give you everything and ask you to configure all of it. nairacloud does fewer things, and makes each one straightforward.",
    points: [
      {
        title: "Naira billing",
        description: "Pay in NGN via Paystack. No foreign-currency friction.",
        icon: "folder",
      },
      {
        title: "Instant instances",
        description: "Pick a plan, image and region — your VPS is ready in minutes.",
        icon: "zap",
      },
      {
        title: "Full control",
        description: "SSH access, custom domains, ports, and a web console for every instance.",
        icon: "terminal",
      },
      {
        title: "Everything in one place",
        description: "Instances, plans, SSH keys, billing and support — one dashboard.",
        icon: "layout",
      },
    ],
  },
  /** Your dashboard, explained in words — the areas of the workspace. */
  workspace: [
    { title: "Instances", description: "Every VPS with its plan, IP and status at a glance.", icon: "terminal" },
    { title: "Plans", description: "Available VPS plans with CPU, RAM, storage and NGN price.", icon: "layers" },
    { title: "SSH keys", description: "Add and manage SSH keys for instance access.", icon: "key-round" },
    { title: "Billing", description: "Wallet, subscriptions, invoices and payment methods.", icon: "folder" },
    { title: "Support", description: "Tickets and replies for account and instance issues.", icon: "help" },
  ],
  platform: {
    eyebrow: "The platform",
    title: "Instances at the core. *Billing and support around them.*",
    description:
      "nairacloud is deliberately focused: virtual private servers, plans, billing and support — a small set of dependable products.",
  },
  instances: {
    eyebrow: "Instances",
    title: "Serve and test your work *seamlessly.*",
    description:
      "Source, image, region, SSH key, launch. The interface stays simple while the platform handles provisioning, networking and health checks.",
  },
  lifecycle: {
    eyebrow: "Instance lifecycle",
    title: "A successful creation is not a running instance.",
    description:
      "Instances move through CREATING, BOOTING and RUNNING, with explicit failure states so you always know which stage needs attention.",
  },
  dashboard: {
    eyebrow: "Your dashboard",
    title: "One place for every instance.",
    description:
      "Instances, plans, SSH keys, billing and support — with instances first.",
  },
  faq: {
    eyebrow: "FAQ",
    title: "Frequently asked questions",
  },
  cta: {
    title: "Start shipping.",
    description:
      "Create an account, pick a plan, or migrate an existing server — then SSH into a running instance.",
  },
} as const
