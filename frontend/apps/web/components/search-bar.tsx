"use client";

import { useState, useRef, useEffect } from "react";
import { MagnifyingGlass, X, Command, ArrowUp, ArrowDown } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";

interface SearchResult {
  title: string;
  href: string;
  description?: string;
  section?: string;
}

const MOCK_RESULTS: SearchResult[] = [
  { title: "Getting Started", href: "/docs/getting-started", description: "Quick start guide for new users", section: "Guides" },
  { title: "Installation", href: "/docs/installation", description: "Install the CLI and dependencies", section: "Guides" },
  { title: "Configuration", href: "/docs/configuration", description: "Configure your project settings", section: "Guides" },
  { title: "Authentication", href: "/docs/authentication", description: "Set up authentication providers", section: "Features" },
  { title: "Database", href: "/docs/database", description: "Database setup and migrations", section: "Features" },
  { title: "Deployment", href: "/docs/deployment", description: "Deploy to production", section: "Guides" },
  { title: "API Reference", href: "/docs/api-reference", description: "Complete API documentation", section: "Reference" },
  { title: "CLI Commands", href: "/docs/cli", description: "Command line interface reference", section: "Reference" },
];

export function SearchBar({ isMobile = false }: { isMobile?: boolean }) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredResults = query
    ? MOCK_RESULTS.filter(
        (r) =>
          r.title.toLowerCase().includes(query.toLowerCase()) ||
          r.description?.toLowerCase().includes(query.toLowerCase()) ||
          r.section?.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
        setQuery("");
        inputRef.current?.blur();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, filteredResults.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, -1));
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      const result = filteredResults[selectedIndex];
      if (result) {
        window.location.href = result.href;
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setQuery("");
      inputRef.current?.blur();
    }
  };

  if (isMobile) {
    return (
      <Sheet>
        <SheetTrigger asChild>
          <button
            className="flex items-center gap-2 w-full rounded-md border border-border bg-control px-3 py-2 text-[12px] font-medium text-text-muted hover:border-border-hover hover:bg-control-active transition-colors"
            aria-label="Search"
          >
            <MagnifyingGlass size={14} weight="duotone" className="shrink-0" />
            <span className="truncate">Search docs...</span>
            <span className="ml-auto flex items-center gap-1 text-[10px] text-text-muted">
              <Command size={10} /> K
            </span>
          </button>
        </SheetTrigger>
        <SheetContent className="w-full max-w-md p-0" side="top">
          <div className="p-4 border-b border-border">
            <div className="relative">
              <MagnifyingGlass size={14} weight="duotone" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(-1);
                }}
                onKeyDown={handleKeyDown}
                onFocus={() => setIsOpen(true)}
                placeholder="Search documentation..."
                className="w-full bg-control border border-border px-10 py-2 pr-8 text-[13px] text-text placeholder:text-text-muted rounded-md focus:outline-none focus:ring-1 focus:ring-accent"
                autoComplete="off"
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
                  aria-label="Clear search"
                >
                  <X size={14} weight="duotone" />
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-text-muted flex items-center gap-1">
              <Command size={10} /> K to open
            </p>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {filteredResults.length > 0 ? (
              <ul role="listbox" className="py-2">
                {filteredResults.map((result, index) => (
                  <li key={result.href}>
                    <a
                      href={result.href}
                      role="option"
                      aria-selected={index === selectedIndex}
                      className={cn(
                        "flex items-start gap-3 px-4 py-2.5 text-[13px] transition-colors",
                        index === selectedIndex ? "bg-nav-active" : "hover:bg-nav-hover"
                      )}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => {
                        setIsOpen(false);
                        setQuery("");
                      }}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-text truncate">{result.title}</p>
                        {result.description && (
                          <p className="text-[11px] text-text-muted truncate">{result.description}</p>
                        )}
                        <p className="text-[10px] text-text-muted uppercase tracking-wider mt-0.5">{result.section}</p>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            ) : query ? (
              <div className="px-4 py-8 text-center text-text-muted text-[13px]">
                No results for "{query}"
              </div>
            ) : (
              <div className="px-4 py-8 text-center text-text-muted text-[13px]">
                Start typing to search...
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <MagnifyingGlass size={14} weight="duotone" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(-1);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 200)}
          placeholder="Search docs..."
          className="w-64 bg-control border border-border pl-10 pr-8 py-2 text-[12px] text-text placeholder:text-text-muted rounded-md focus:outline-none focus:ring-1 focus:ring-accent hover:border-border-hover transition-colors"
          autoComplete="off"
        />
        {query && (
          <button
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
            aria-label="Clear search"
          >
            <X size={14} weight="duotone" />
          </button>
        )}
      </div>
      <div className="absolute top-full left-0 right-0 mt-1 z-50" style={{ display: isOpen && query ? "block" : "none" }}>
        <div className="bg-surface border border-border rounded-md shadow-lg overflow-hidden">
          {filteredResults.length > 0 ? (
            <ul role="listbox" className="py-1 max-h-60 overflow-y-auto">
              {filteredResults.map((result, index) => (
                <li key={result.href}>
                  <a
                    href={result.href}
                    role="option"
                    aria-selected={index === selectedIndex}
                    className={cn(
                      "flex items-start gap-3 px-3 py-2 text-[12px] transition-colors",
                      index === selectedIndex ? "bg-nav-active" : "hover:bg-nav-hover"
                    )}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => {
                      setIsOpen(false);
                      setQuery("");
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text truncate">{result.title}</p>
                      {result.description && (
                        <p className="text-[10px] text-text-muted truncate">{result.description}</p>
                      )}
                      <p className="text-[9px] text-text-muted uppercase tracking-wider mt-0.5">{result.section}</p>
                    </div>
                    {index === selectedIndex && <Command size={12} weight="duotone" className="text-accent shrink-0 mt-0.5" />}
                  </a>
                </li>
              ))}
            </ul>
          ) : query ? (
            <div className="px-4 py-4 text-center text-text-muted text-[12px]">
              No results for "{query}"
            </div>
          ) : (
            <div className="px-4 py-4 text-center text-text-muted text-[12px]">
              Start typing to search...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}