/**
 * Homepage section copy. Section titles for Instances, Plans, Billing and Support are the brand
 * lines — everything else stays plain and technical.
 */

export const homeCopy = {
  hero: {
    announcement: {
      label: "nairacloud — cloud compute in Nigeria, priced in Naira.",
      cta: "Create an instance",
      href: "/dashboard/instances/new",
    },
    headline: "Deploy virtual private servers in minutes.",
    description:
      "Pick a plan, choose an image and region, add your SSH key, and your instance is ready. Billing in NGN via Paystack.",
    points: ["Instant boot", "NGN billing", "SSH access"],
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
        icon: "credit-card",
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
    { title: "Instances", description: "Every VPS with its plan, IP and status at a glance.", icon: "computer" },
    { title: "Plans", description: "Available VPS plans with CPU, RAM, storage and NGN price.", icon: "layers" },
    { title: "SSH keys", description: "Add and manage SSH keys for instance access.", icon: "key" },
    { title: "Billing", description: "Wallet, subscriptions, invoices and payment methods.", icon: "credit-card" },
    { title: "Support", description: "Tickets and replies for account and instance issues.", icon: "headset" },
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
    title: "Get started with nairacloud.",
    description:
      "Create an account, fund your wallet and launch your first instance.",
  },
} as const
