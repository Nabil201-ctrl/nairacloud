"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CaretDown, CaretRight, BookOpen, Terminal, Gear, Lightning, Shield, Globe, Database, Key, Package, Cube } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";

interface NavItem {
  title: string;
  href?: string;
  icon?: React.ReactNode;
  children?: NavItem[];
  badge?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const navigation: NavSection[] = [
  {
    label: "Getting Started",
    items: [
      { title: "Introduction", href: "/docs/introduction", icon: <BookOpen size={13} weight="duotone" /> },
      { title: "Quick Start", href: "/docs/quick-start", icon: <Lightning size={13} weight="duotone" /> },
      { title: "Installation", href: "/docs/installation", icon: <Terminal size={13} weight="duotone" /> },
      { title: "Configuration", href: "/docs/configuration", icon: <Gear size={13} weight="duotone" /> },
    ],
  },
  {
    label: "Core Concepts",
    items: [
      { title: "Architecture", href: "/docs/architecture", icon: <Cube size={13} weight="duotone" /> },
      { title: "Authentication", href: "/docs/authentication", icon: <Shield size={13} weight="duotone" /> },
      { title: "Database", href: "/docs/database", icon: <Database size={13} weight="duotone" /> },
      { title: "API Routes", href: "/docs/api-routes", icon: <Globe size={13} weight="duotone" /> },
    ],
  },
  {
    label: "Features",
    items: [
      { title: "Real-time", href: "/docs/realtime", icon: <Lightning size={13} weight="duotone" /> },
      { title: "File Storage", href: "/docs/storage", icon: <Package size={13} weight="duotone" /> },
      { title: "Edge Functions", href: "/docs/edge", icon: <Key size={13} weight="duotone" /> },
    ],
  },
  {
    label: "Advanced",
    items: [
      { title: "Middleware", href: "/docs/middleware", icon: <Gear size={13} weight="duotone" /> },
      { title: "Testing", href: "/docs/testing", icon: <Shield size={13} weight="duotone" /> },
      { title: "Performance", href: "/docs/performance", icon: <Lightning size={13} weight="duotone" /> },
    ],
  },
];

export function SidebarNavigation() {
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

  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Documentation navigation">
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
              "space-y-0.5 pl-2 overflow-hidden transition-all duration-200 ease-out",
              !expandedSections.includes(`section-${sectionIndex}`) && "max-h-0 opacity-0 pointer-events-none"
            )}
          >
            {section.items.map((item) => (
              <li key={item.title}>
                <Link
                  href={item.href || "#"}
                  className={cn(
                    "flex items-center gap-2 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors",
                    isActive(item.href || "")
                      ? "text-accent bg-nav-active"
                      : "text-text-secondary hover:text-text hover:bg-nav-hover"
                  )}
                  aria-current={isActive(item.href || "") ? "page" : undefined}
                >
                  {item.icon && <span className="shrink-0">{item.icon}</span>}
                  <span className="truncate">{item.title}</span>
                  {item.badge && (
                    <span className="ml-auto px-1.5 py-0.5 text-[9px] font-medium text-accent bg-accent/10 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}