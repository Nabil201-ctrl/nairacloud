"use client";

import { useEffect, useState } from "react";
import { cn } from "@nairacloud/ui";
import Link from "next/link";

interface TocItem {
  id: string;
  title: string;
  level: number;
  children?: TocItem[];
}

interface TableOfContentsProps {
  items: TocItem[];
  className?: string;
}

export function TableOfContents({ items, className }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>("");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      {
        rootMargin: "-100px 0px -66%",
        threshold: 0.1,
      }
    );

    items.forEach((item) => {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
      item.children?.forEach((child) => {
        const childEl = document.getElementById(child.id);
        if (childEl) observer.observe(childEl);
      });
    });

    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Table of contents"
      className={cn(
        "sticky top-20 h-[calc(100vh-6rem)] overflow-y-auto px-3 py-4",
        "hidden lg:block",
        className
      )}
    >
      <p className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        On this page
      </p>
      <ul className="space-y-1" role="list">
        {items.map((item) => (
          <li key={item.id} className={item.level > 1 ? "pl-6" : ""}>
            <Link
              href={`#${item.id}`}
              className={cn(
                "block px-2 py-1.5 rounded-[6px] text-[12px] leading-relaxed transition-colors",
                activeId === item.id
                  ? "text-accent bg-accent/10 font-medium"
                  : "text-text-muted hover:text-text hover:bg-nav-hover"
              )}
              onClick={(e) => {
                e.preventDefault();
                const el = document.getElementById(item.id);
                if (el) {
                  el.scrollIntoView({ behavior: "smooth", block: "start" });
                  history.pushState(null, "", `#${item.id}`);
                  setActiveId(item.id);
                }
              }}
            >
              {item.title}
            </Link>
            {item.children && item.children.length > 0 && (
              <ul className="mt-1 space-y-1 border-l border-border pl-3 ml-2">
                {item.children.map((child) => (
                  <li key={child.id}>
                    <Link
                      href={`#${child.id}`}
                      className={cn(
                        "block px-2 py-1 rounded-[6px] text-[11px] leading-relaxed transition-colors",
                        activeId === child.id
                          ? "text-accent bg-accent/10 font-medium"
                          : "text-text-muted hover:text-text hover:bg-nav-hover"
                      )}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(child.id);
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth", block: "start" });
                          history.pushState(null, "", `#${child.id}`);
                          setActiveId(child.id);
                        }
                      }}
                    >
                      {child.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function useTableOfContents(): TocItem[] {
  const [items, setItems] = useState<TocItem[]>([]);

  useEffect(() => {
    const headings = document.querySelectorAll("article h2, article h3");
    const extracted: TocItem[] = [];
    let currentH2: TocItem | null = null;

    headings.forEach((heading) => {
      if (!heading.id) {
        const id = heading.textContent
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        if (id) heading.id = id;
      }
      if (!heading.id) return;

      const level = Number(heading.tagName[1]);
      const item: TocItem = {
        id: heading.id,
        title: heading.textContent || "",
        level,
      };

      if (level === 2) {
        currentH2 = item;
        extracted.push(item);
      } else if (level === 3 && currentH2) {
        if (!currentH2.children) currentH2.children = [];
        currentH2.children.push(item);
      }
    });

    setItems(extracted);
  }, []);

  return items;
}