"use client";

import { CircleNotch } from "@phosphor-icons/react";

export default function InstancesLoading() {
  return (
    <div className="flex h-[40vh] w-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <CircleNotch size={32} className="animate-spin text-accent" />
        <p className="text-sm text-text-muted">Loading instances…</p>
      </div>
    </div>
  );
}
