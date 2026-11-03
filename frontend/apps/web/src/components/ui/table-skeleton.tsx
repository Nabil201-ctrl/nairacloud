"use client"

import * as React from "react"

import { Skeleton } from "@/components/ui/skeleton"

type TableSkeletonProps = {
  rows?: number
  columns?: number
}

export function TableSkeleton({ rows = 6, columns = 5 }: TableSkeletonProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-border-subtle bg-card">
      <table className="w-full table-fixed border-collapse text-left">
        <thead className="bg-surface/50">
          <tr>
            {[...Array(columns)].map((_, i) => (
              <th key={i} className="px-4 py-2.5">
                <Skeleton className="h-4 w-24" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-faint">
          {[...Array(rows)].map((_, rowIdx) => (
            <tr key={rowIdx} className="hover:bg-surface/40">
              {[...Array(columns)].map((_, colIdx) => (
                <td key={colIdx} className="px-4 py-3">
                  <Skeleton className="h-4" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
