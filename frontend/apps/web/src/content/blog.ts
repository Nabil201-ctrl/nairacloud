import type { ContentBlock } from "@/content/types"

export type BlogPost = {
  slug: string
  title: string
  excerpt: string
  /** ISO date, YYYY-MM-DD */
  date: string
  author: string
  readingTime: string
  tag: string
  blocks: readonly ContentBlock[]
}

// TODO: drafts written from the product brief — have the team review before publishing.
export const posts: readonly BlogPost[] = [
  {
    slug: "introducing-nairacloud",
    title: "Introducing nairacloud: cloud compute in Nigeria, priced in Naira",
    excerpt:
      "Instances at the core, billing and support around it, and nothing you'll have to ignore. Here's what we're building and why.",
    date: "2026-10-10",
    author: "The nairacloud team",
    readingTime: "4 min read",
    tag: "Announcement",
    blocks: [
      {
        type: "p",
        text: "nairacloud is a lightweight developer cloud. It's built to take you from code to a running instance with as little friction as possible — and to give you a small, useful set of tools around that workflow.",
      },
      { type: "h2", text: "What's in the first release" },
      {
        type: "ul",
        items: [
          "Virtual private servers across multiple plans: CPU, RAM, storage and NGN pricing.",
          "Your dashboard — one workspace for instances, plans, billing, SSH keys and support.",
          "NGN billing via Paystack — pay in Naira, no foreign-currency friction.",
          "Referral program — invite others and earn credit when they deploy.",
        ],
      },
      { type: "h2", text: "What we left out, on purpose" },
      {
        type: "p",
        text: "We're not trying to be a hyperscale cloud. Custom domains aren't in the first release. We kept the product surface small — instances, plans, billing, support — and we're not adding more until the core is dependable.",
      },
      {
        type: "callout",
        title: "Opening in waves",
        text: "nairacloud is in development. Join the waitlist and we'll email you when your invite is ready.",
      },
    ],
  },
  {
    slug: "build-time-vs-run-time",
    title: "A build that passed isn't an instance that runs",
    excerpt: "Build time, run time, and the instance states that tell you which one went wrong.",
    date: "2026-10-01",
    author: "The nairacloud team",
    readingTime: "5 min read",
    tag: "Engineering",
    blocks: [
      {
        type: "p",
        text: "A green build is satisfying. It's also not the finish line. The build turns your repository into something runnable; the run is whether that something actually starts, stays healthy and serves traffic.",
      },
      { type: "h2", text: "Build time" },
      {
        type: "p",
        text: "Image selection, provisioning, networking and health checks. If this fails, you get `BUILD_FAILED` and the logs that explain it.",
      },
      { type: "h2", text: "Run time" },
      {
        type: "p",
        text: "The running instance, its CPU and memory, disk and network behaviour. If the rollout fails you'll see `START_FAILED`; if a running instance falls over, `STOPPED`.",
      },
      {
        type: "code",
        title: "Instance lifecycle",
        code: `CREATING → BOOTING → RUNNING

CREATING  ✕ BUILD_FAILED
BOOTING   ✕ START_FAILED
RUNNING   ✕ STOPPED`,
      },
      {
        type: "p",
        text: "Separating these states means the instance screen can stay simple while still telling you the truth about what happened.",
      },
    ],
  },
]

export const sortedPosts = [...posts].sort((a, b) => b.date.localeCompare(a.date))

export function getPost(slug: string): BlogPost | undefined {
  return posts.find((post) => post.slug === slug)
}
