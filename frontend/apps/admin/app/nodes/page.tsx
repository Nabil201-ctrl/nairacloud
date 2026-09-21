"use client";

import { useEffect, useState } from "react";
import { PageHead } from "@/components/ui";
import { api } from "@/lib/api";
import { useRealtime, ProbeProgressData } from "@/hooks/use-realtime";

export default function TestPage() {
  const [nodes, setNodes] = useState<any[]>([]);
  const [pending, setPending] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "terminal">("grid");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [logModalNode, setLogModalNode] = useState<any | null>(null);
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [probeProgress, setProbeProgress] = useState<any[]>([]);

  const { isConnected, probeProgress: realtimeProbeProgress, clearProbeProgress } = useRealtime();

  useEffect(() => {
    if (realtimeProbeProgress.length > 0) {
      setProbeProgress(realtimeProbeProgress);
    }
  }, [realtimeProbeProgress]);

  const handleProbe = async (ip: string, sshUser: string, sshPassword?: string, sshPrivateKey?: string) => {
    return { success: true };
  };

  const handleOnboard = async (dto: any) => {
  };

  const refetch = async () => {
  };

  useEffect(() => {
  }, []);

  useEffect(() => {
  }, []);

  const activeTerminalNode = null;

  return (
    <div>
      <div className="flex h-full flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Nodes</h1>
            <p className="text-text-muted mt-1">Manage your compute nodes</p>
          </div>
        </div>
      </div>
    </div>
  );
}
