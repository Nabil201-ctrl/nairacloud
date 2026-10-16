"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  MagnifyingGlass,
  ArrowRight,
  Package,
  Globe,
  Terminal,
  HardDrives,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import { formatUsd } from "@nairacloud/ui";
import {
  PageHead,
  Pill,
  inputCls,
  btnPrimary,
  btnGhost,
} from "@/components/ui";
import { api } from "@/lib/api";

type App = {
  id: string;
  slug: string;
  name: string;
  category: string;
  icon?: string | null;
  description?: string | null;
  minRam: number;
  recommendedRam: number;
  minDisk: number;
  defaultPort: number;
  status: string;
};

type Category = "all" | "support" | "dev-tool" | "ai" | "website";

const CATEGORIES: Array<{ key: Category; label: string }> = [
  { key: "all", label: "All Apps" },
  { key: "support", label: "Support" },
  { key: "dev-tool", label: "Developer Tools" },
  { key: "ai", label: "AI" },
  { key: "website", label: "Websites" },
];

export default function MarketplacePage() {
  const [apps, setApps] = useState<App[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category>("all");

  const loadApps = async () => {
    try {
      const data = (await api().get("/v1/clusters/apps")) as App[];
      setApps(data ?? []);
    } catch (err) {
      toast.error("Failed to load app marketplace");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadApps();
  }, []);

  const filtered = apps.filter((a) => {
    const matchQuery = a.name.toLowerCase().includes(q.toLowerCase());
    const matchCat = category === "all" || a.category === category;
    return matchQuery && matchCat;
  });

  const categoryIcon = (cat: string) => {
    switch (cat) {
      case "support": return <Package size={18} weight="bold" />;
      case "dev-tool": return <Terminal size={18} weight="bold" />;
      case "ai": return <Package size={18} weight="bold" />;
      case "website": return <HardDrives size={18} weight="bold" />;
      default: return <Package size={18} weight="bold" />;
    }
  };

  return (
    <div className="space-y-6">
      <PageHead
        title="App Marketplace"
        sub="Deploy open-source apps in one click. Pay in Naira. Every cluster comes pre-installed with your app, database, and SSL."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-border/70 bg-surface/40 p-0.5">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search apps…"
                className="w-full rounded-md border-none bg-transparent px-4 py-2 text-sm text-text focus:ring-0 placeholder:text-text-muted/50"
              />
              <MagnifyingGlass size={14} className="text-text-muted" />
            </div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadApps();
              }}
              className={btnGhost}
            >
              <ArrowsClockwise size={14} className={loading ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        }
      />

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setCategory(c.key)}
            className={`press rounded-full border px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider transition-colors ${
              category === c.key
                ? "border-accent bg-accent/10 text-accent hover:bg-accent/20"
                : "border-border/70 bg-surface/40 text-text-muted hover:border-border-hover hover:text-text"
            }`}
          >
            {categoryIcon(c.key)}
            <span className="ml-1.5">{c.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="rounded-xl border border-border/70 bg-surface/30 p-6 animate-pulse">
              <div className="h-12 w-12 rounded-lg bg-border/60 mb-4" />
              <div className="h-3 w-3/4 bg-border/60 rounded mb-2" />
              <div className="h-2 w-1/2 bg-border/60 rounded" />
              <div className="mt-4 h-3 w-1/3 bg-border/60 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-surface/20 px-6 py-14 text-center">
          <Package size={36} className="mb-4 text-text-muted/60" />
          <h3 className="text-base font-semibold text-text">No apps found</h3>
          <p className="mt-1 text-sm text-text-muted">
            Try a different search or category.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((app) => (
            <Link
              key={app.id}
              href={`/marketplace/${app.slug}`}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-border/80 bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all duration-200 hover:border-border-hover hover:shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface border border-border/80 shadow-inner">
                  {app.icon ? (
                    <img
                      src={app.icon}
                      alt={`${app.name} logo`}
                      className="h-8 w-8 object-contain"
                    />
                  ) : (
                    categoryIcon(app.category)
                  )}
                </div>
                <Pill
                  tone={
                    app.category === "dev-tool" ? "info" : app.category === "support" ? "accent" : "muted"
                  }
                  className="bg-surface border-border/60"
                >
                  {app.category}
                </Pill>
              </div>

              <h3 className="font-mono text-base font-bold text-text hover:text-accent transition-colors group-hover:text-accent">
                {app.name}
              </h3>
              <p className="mt-2 text-sm text-text-muted line-clamp-2">
                {app.description ?? "Open-source app for one-click deployment."}
              </p>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-text-muted">
                  <span>Minimum RAM</span>
                  <span>{app.minRam / 1024} GB</span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-text-muted">
                  <span>Recommended RAM</span>
                  <span className="font-semibold text-text">{app.recommendedRam / 1024} GB</span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-text-muted">
                  <span>Disk</span>
                  <span>{app.minDisk} GB</span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-text-muted">
                  <span>Port</span>
                  <span>{app.defaultPort}</span>
                </div>
              </div>

              <div className="mt-auto flex items-center gap-2 pt-4 border-t border-border/50">
                <ArrowRight size={14} className="text-accent" />
                <span className="text-xs font-bold text-accent uppercase tracking-wider">Deploy App</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
