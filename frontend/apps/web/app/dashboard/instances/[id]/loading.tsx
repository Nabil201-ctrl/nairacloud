"use client";

import { GridSkeleton } from "@nairacloud/ui";

export default function InstanceLoading() {
  return (
    <div className="space-y-8">
      <div className="h-8 w-48 rounded bg-surface" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="col-span-4 h-16 rounded bg-surface" />
        <div className="h-24 rounded bg-surface" />
        <div className="h-24 rounded bg-surface" />
        <div className="h-24 rounded bg-surface" />
      </div>
      <div className="h-40 rounded bg-surface" />
      <div className="h-64 rounded bg-surface" />
    </div>
  );
}
