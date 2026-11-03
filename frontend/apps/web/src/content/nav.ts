import type { NavGroup, NavLink } from "@/content/types"

export const productMenu: readonly NavLink[] = [
  {
    label: "Instances",
    href: "/dashboard/instances",
    description: "Virtual private servers in Nigeria, priced in Naira.",
    icon: "terminal",
  },
  {
    label: "Plans",
    href: "/dashboard/plans",
    description: "Simple, predictable NGN pricing.",
    icon: "layers",
  },
  {
    label: "Billing",
    href: "/dashboard/billing",
    description: "Wallet, invoices, and Paystack payments.",
    icon: "folder",
  },
  {
    label: "SSH Keys",
    href: "/dashboard/ssh-keys",
    description: "Secure access to your instances.",
    icon: "key-round",
  },
  {
    label: "Support",
    href: "/dashboard/support",
    description: "Help and support tickets.",
    icon: "help",
  },
]

export const mainNav: readonly NavLink[] = [
  { label: "About", href: "/about" },
  { label: "Blog", href: "/blog" },
  { label: "Docs", href: "/docs" },
  { label: "Contact", href: "/contact" },
]

export const footerNav: readonly NavGroup[] = [
  {
    title: "Product",
    links: [
      { label: "Instances", href: "/dashboard/instances" },
      { label: "Plans", href: "/dashboard/plans" },
      { label: "Billing", href: "/dashboard/billing" },
      { label: "SSH Keys", href: "/dashboard/ssh-keys" },
      { label: "Support", href: "/dashboard/support" },
    ],
  },
  {
    title: "Early access",
    links: [
      { label: "Join the waitlist", href: "/waitlist" },
      { label: "Roadmap", href: "/roadmap" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Blog", href: "/blog" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Docs",
    links: [{ label: "Documentation", href: "/docs" }],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy policy", href: "/legal/privacy" },
      { label: "Terms of service", href: "/legal/terms" },
    ],
  },
]
