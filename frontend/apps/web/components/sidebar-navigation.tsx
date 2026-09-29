"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CaretDown,
  BookOpen,
  Terminal,
  Key,
  Globe,
  Package,
  Pulse,
  CreditCard,
  Code,
} from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";
import { getDocNavSections } from "@/lib/docs-nav";

const ICONS: Record<string, React.ReactNode> = {
  "getting-started": <BookOpen size={13} weight="duotone" />,
  "creating-an-instance": <Package size={13} weight="duotone" />,
  "ssh-access": <Key size={13} weight="duotone" />,
  "networking-firewall": <Globe size={13} weight="duotone" />,
  "docker-caddy": <Terminal size={13} weight="duotone" />,
  "vps-monitoring": <Pulse size={13} weight="duotone" />,
  "billing-subscriptions": <CreditCard size={13} weight="duotone" />,
  "api-reference": <Code size={13} weight="duotone" />,
};

const navigation = getDocNavSections();

export function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const [expandedSections, setExpandedSections] = useState<string[]>(
    navigation.map((_, i) => `section-${i}`)
  );

  const toggleSection = (index: number) => {
    setExpandedSections((prev) =>
      prev.includes(`section-${index}`)
        ? prev.filter((s) => s !== `section-${index}`)
        : [...prev, `section-${index}`]
    );
  };

  const isActive = (slug: string) => pathname === `/docs/${slug}`;

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Documentation navigation">
      <Link
        href="/docs"
        {...(onNavigate ? { onClick: onNavigate } : {})}
        className={cn(
          "flex items-center gap-2 mx-1 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors",
          pathname === "/docs"
            ? "text-accent bg-nav-active"
            : "text-text-secondary hover:text-text hover:bg-nav-hover"
        )}
        {...(pathname === "/docs" ? { "aria-current": "page" as const } : {})}
      >
        <BookOpen size={13} weight="duotone" className="shrink-0" />
        Docs home
      </Link>

      {navigation.map((section, sectionIndex) => (
        <section key={section.label} className="space-y-1">
          <button
            type="button"
            onClick={() => toggleSection(sectionIndex)}
            className="flex items-center justify-between w-full px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted hover:text-text transition-colors"
            aria-expanded={expandedSections.includes(`section-${sectionIndex}`)}
          >
            <span>{section.label}</span>
            <CaretDown
              size={12}
              weight="duotone"
              className={cn(
                "transition-transform text-text-muted",
                expandedSections.includes(`section-${sectionIndex}`) && "rotate-180"
              )}
            />
          </button>

          <ul
            role="list"
            className={cn(
              "space-y-0.5 pl-1 overflow-hidden transition-all duration-200 ease-out",
              !expandedSections.includes(`section-${sectionIndex}`) && "max-h-0 opacity-0 pointer-events-none"
            )}
          >
            {section.items.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/docs/${item.slug}`}
                  {...(onNavigate ? { onClick: onNavigate } : {})}
                  className={cn(
                    "flex items-center gap-2 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors",
                    isActive(item.slug)
                      ? "text-accent bg-nav-active"
                      : "text-text-secondary hover:text-text hover:bg-nav-hover"
                  )}
                  {...(isActive(item.slug) ? { "aria-current": "page" as const } : {})}
                >
                  <span className="shrink-0">{ICONS[item.slug]}</span>
                  <span className="truncate">{item.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
