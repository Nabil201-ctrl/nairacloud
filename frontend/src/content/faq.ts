export type FaqItem = {
  question: string
  answer: string
}

// TODO: confirm answers with the team before launch.
export const faq: readonly FaqItem[] = [
  {
    question: "Can I use nairacloud today?",
    answer:
      "Not yet. nairacloud is in active development and will open in waves. Join the waitlist and we'll email you when your invite is ready.",
  },
  {
    question: "What can I deploy?",
    answer:
      "Virtual private servers in Nigeria. Choose a plan, image and region, add your SSH key, and your instance is ready. Our focus is making instances reliable before adding more.",
  },
  {
    question: "What do I configure when I deploy?",
    answer:
      "Only what an instance needs: plan, image, region and SSH key. Billing, networking and health checks are handled by the platform.",
  },
  {
    question: "How will I know if an instance fails?",
    answer:
      "Every instance reports explicit states. An instance problem shows as ERROR, and a running instance that stops as STOPPED — each with the relevant logs.",
  },
  {
    question: "Is nairacloud a web host?",
    answer:
      "Not in the traditional sense. There's no cPanel or WordPress hosting. nairacloud is a developer cloud built around virtual private servers, with plans, billing, SSH keys, support and referrals around it.",
  },
  {
    question: "Can I connect a custom domain?",
    answer: "Custom domains aren't part of the first release. Every instance gets an address you can point your domain to.",
  },
]
