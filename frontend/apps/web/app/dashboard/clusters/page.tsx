"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Package, Terminal, Globe, ArrowRight, Clock, HardDrives } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { PageHeader, PrimaryButton, LinkButton } from "@/components/dashboard";
import { EmptyState } from "@nairacloud/ui";

type Cluster = {
  id: string;
  appId: string;
  planId: string;
  status: string;
  incusName?: string | null;
  domain?: string | null;
  ipv4?: string | null;
  port?: number | null;
  createdAt: string;
  updatedAt: string;
};

export default function ClustersPage() {
  const router = useRouter();
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [loading, setLoading] = useState(true);

  const loadClusters = async () => {
    try {
      const data = (await api().get("/v1/clusters")) as Cluster[];
      setClusters(data ?? []);
    } catch (err) {
      toast.error("Failed to load clusters");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClusters();
  }, []);

  const deleteCluster = async (id: string) => {
    if (!confirm("Delete this cluster? This cannot be undone.")) return;
    try {
      await api().del(`/v1/clusters/${id}`);
      toast.success("Cluster deleted");
      await loadClusters();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Delete failed");
    }
  };

  const statusTone = (status: string) => {
    switch (status) {
      case "RUNNING": return "accent";
      case "PROVISIONING": return "info";
      case "STOPPED": return "muted";
      case "FAILED": return "danger";
      default: return "muted";
    }
  };

  const categoryIcon = (appId: string) => {
    switch (appId) {
      case "chatwoot": return <Package size={18} weight="bold" />;
      case "n8n": return <Terminal size={18} weight="bold" />;
      case "wordpress": return <Globe size={18} weight="bold" />;
      default: return <Package size={18} weight="bold" />;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clusters"
        description="One-click open-source apps, pre-installed and running. Billed monthly in USD."
        actions={
          <LinkButton href="/dashboard/clusters/new">
            <ArrowRight size={14} weight="bold" />
            <span>New Cluster</span>
          </LinkButton>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border-faint bg-main p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">Total Clusters</p>
          <p className="text-2xl font-bold tabular-nums text-white">{clusters.length}</p>
        </div>
        <div className="rounded-xl border border-border-faint bg-main p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">Running</p>
          <p className="text-2xl font-bold tabular-nums text-white">{clusters.filter((c) => c.status === "RUNNING").length}</p>
        </div>
        <div className="rounded-xl border border-border-faint bg-main p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">Provisioning</p>
          <p className="text-2xl font-bold tabular-nums text-white">{clusters.filter((c) => c.status === "PROVISIONING").length}</p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-border-faint bg-main/40 p-6 animate-pulse">
              <div className="h-10 w-10 rounded-lg bg-border-faint mb-3" />
              <div className="h-3 w-2/3 bg-border-faint rounded mb-2" />
              <div className="h-2 w-1/2 bg-border-faint rounded" />
            </div>
          ))}
        </div>
      ) : clusters.length === 0 ? (
        <EmptyState
          icon={<Package size={40} className="text-text-secondary" />}
          title="No clusters yet"
          body="Deploy your first open-source app cluster — Chatwoot, n8n, WordPress, and more."
          action={
            <LinkButton href="/dashboard/clusters/new">
              <ArrowRight size={14} weight="bold" />
              <span>New Cluster</span>
            </LinkButton>
          }
        />
      ) : (
        <div className="rounded-lg border border-border-faint bg-main p-6 elev-1">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border-faint bg-main/50">
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-secondary">App</th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-secondary">Domain</th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-secondary">Status</th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-secondary">Created</th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-secondary text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {clusters.map((c) => (
                  <tr key={c.id} className="hover:bg-main/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {appIcon(c.appId)}
                        <span className="font-mono text-text">{c.appId}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.domain ? (
                        <a href={`https://${c.domain}`} target="_blank" rel="noopener noreferrer" className="font-mono text-accent hover:underline truncate max-w-xs block">
                          {c.domain}
                        </a>
                      ) : (
                        <span className="font-mono text-text-secondary">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        c.status === "RUNNING"
                          ? "bg-accent/10 text-accent border border-accent/20"
                          : c.status === "PROVISIONING"
                            ? "bg-info/10 text-info border border-info/20"
                            : c.status === "FAILED"
                              ? "bg-danger/10 text-danger border border-danger/20"
                              : "bg-surface text-text-secondary border border-surface"
                      }`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteCluster(c.id)}
                        className="font-mono text-[11px] text-danger hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function appIcon(appId: string) {
  const icons: Record<string, string> = {
    chatwoot: "https://cdn.simpleicons.org/chatwoot/16A34A",
    n8n: "https://cdn.simpleicons.org/n8n/E03A3E",
    wordpress: "https://cdn.simpleicons.org/wordpress/21759B",
    supabase: "https://cdn.simpleicons.org/supabase/3ECF8E",
    gitea: "https://cdn.simpleicons.org/gitea/65CD34",
    jenkins: "https://cdn.simpleicons.org/jenkins/D24939",
    appwrite: "https://cdn.simpleicons.org/appwrite/F02E65",
    plane: "https://cdn.simpleicons.org/plane/2563EB",
  };
  const src = icons[appId];
  if (!src) return <Package size={16} weight="bold" />;
  return <img src={src} alt={`${appId} logo`} className="h-5 w-5 object-contain" />;
}

function categoryIcon(cat: string) {
  switch (cat) {
    case "support": return <Package size={18} weight="bold" />;
    case "dev-tool": return <Terminal size={18} weight="bold" />;
    case "ai": return <Package size={18} weight="bold" />;
    case "website": return <HardDrives size={18} weight="bold" />;
    default: return <Package size={18} weight="bold" />;
  }
}
