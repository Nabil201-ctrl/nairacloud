import { posts } from "@/content/blog"
import { DOCS } from "@/lib/docs"
 
type PublicRoute = {
  path: string
  lastModified?: string
  priority: number
}

/**
 * Canonical, indexable routes on the public NairaCloud website.
 * Keep this list aligned with the actual App Router pages. Private account
 * routes and dashboard URLs must never be added here.
 */
export function publicRoutes(): PublicRoute[] {
  const staticRoutes: PublicRoute[] = [
    { path: "/", priority: 1 },
    { path: "/pricing", priority: 0.9 },
    { path: "/waitlist", priority: 0.9 },
    { path: "/deploy", priority: 0.9 },
    { path: "/first-vps", priority: 0.8 },
    { path: "/docs", priority: 0.8 },
    { path: "/runtimes", priority: 0.8 },
    { path: "/codepad", priority: 0.8 },
    { path: "/storage", priority: 0.8 },
    { path: "/tools", priority: 0.8 },
    { path: "/roadmap", priority: 0.7 },
    { path: "/blog", priority: 0.7 },
    { path: "/about", priority: 0.5 },
    { path: "/contact", priority: 0.5 },
    { path: "/privacy", priority: 0.3 },
    { path: "/terms", priority: 0.3 },
    { path: "/dpa", priority: 0.2 },
    { path: "/legal/privacy", priority: 0.2 },
    { path: "/legal/terms", priority: 0.2 },
  ]

  const blogRoutes: PublicRoute[] = posts.map((post) => ({
    path: `/blog/${post.slug}`,
    lastModified: post.date,
    priority: 0.5,
  }))

  const documentationRoutes: PublicRoute[] = DOCS.map((doc) => ({
    path: `/docs/${doc.slug}`,
    priority: 0.6,
  }))

  return [...staticRoutes, ...blogRoutes, ...documentationRoutes]
}
