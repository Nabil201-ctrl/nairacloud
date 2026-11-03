"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { getDocNavSections } from "@/lib/docs-nav"
import { Container } from "@/components/shared/container"
import { Icon } from "@/components/shared/icon"

const sections = getDocNavSections()

function DocsNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <nav aria-label="Documentation navigation" className="flex flex-col gap-6">
      <Link
        href="/docs"
        onClick={onNavigate}
        aria-current={pathname === "/docs" ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          pathname === "/docs"
            ? "bg-muted text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon name="book" />
        Docs home
      </Link>

      {sections.map((section) => (
        <section key={section.label} className="flex flex-col gap-1">
          <p className="px-3 font-mono text-[10px] font-medium tracking-eyebrow text-muted-foreground uppercase">
            {section.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = pathname === `/docs/${item.slug}`
              return (
                <li key={item.slug}>
                  <Link
                    href={`/docs/${item.slug}`}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-lg px-3 py-1.5 text-sm transition-colors",
                      active
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {item.title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </nav>
  )
}

/** Documentation layout: sticky section navigation on the left, optional "On this page" rail right. */
export function DocsShell({ children, rightRail }: { children: React.ReactNode; rightRail?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    document.body.style.overflow = open ? "hidden" : ""
    return () => {
      document.body.style.overflow = ""
    }
  }, [open])

  return (
    <>
      <div className="pt-28 pb-20 sm:pt-36 sm:pb-24">
        <Container className="flex items-start gap-10">
          <aside className="sticky top-28 hidden h-[calc(100vh-8rem)] w-56 shrink-0 overflow-y-auto pr-2 lg:block">
            <DocsNav />
          </aside>

          <div className="min-w-0 flex-1">
            <div className="mb-8 lg:hidden">
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card px-4 py-2 text-sm font-medium text-foreground"
                aria-expanded={open}
                aria-label="Open documentation menu"
              >
                <Icon name="menu" />
                Documentation menu
              </button>
            </div>

            <div className={cn("mx-auto flex w-full items-start gap-10", rightRail ? "max-w-6xl" : "max-w-3xl")}>
              <div className="min-w-0 flex-1">{children}</div>
              {rightRail ? (
                <aside className="sticky top-28 hidden w-48 shrink-0 xl:block" aria-label="On this page">
                  {rightRail}
                </aside>
              ) : null}
            </div>
          </div>
        </Container>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Documentation menu">
          <button
            type="button"
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            aria-label="Close documentation menu"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border/70 bg-background shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border/70 px-4">
              <span className="font-heading text-lg font-medium">Documentation</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close documentation menu"
              >
                <Icon name="x" />
              </button>
            </div>
            <div className="overflow-y-auto p-3">
              <DocsNav onNavigate={() => setOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  )
}
