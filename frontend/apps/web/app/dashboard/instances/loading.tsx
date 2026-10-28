"use client";

import { GridSkeleton } from "@nairacloud/ui";

export default function InstancesLoading() {
  return (
    <div className="space-y-8">
      <div className="h-8 w-48 rounded bg-surface" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <GridSkeleton items={6} cols={{ base: 1, sm: 2, lg: 3 }} />
      </div>
    </div>
  );
}
