"use client";

import dynamic from "next/dynamic";
import { cn } from "@nairacloud/ui";

export type { ChartPoint } from "./smooth-line-chart-inner";

function ChartFallback({ height = 180, className }: { height?: number; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("w-full rounded-sm bg-surface/40", className)}
      style={{ height }}
    />
  );
}

const loadBar = () => import("./smooth-line-chart-inner").then((m) => m.SmoothBarChart);
const loadLine = () => import("./smooth-line-chart-inner").then((m) => m.SmoothLineChart);
const loadArea = () => import("./smooth-line-chart-inner").then((m) => m.SmoothAreaChart);

export const SmoothBarChart = dynamic(loadBar, {
  ssr: false,
  loading: () => <ChartFallback />,
});

export const SmoothLineChart = dynamic(loadLine, {
  ssr: false,
  loading: () => <ChartFallback />,
});

export const SmoothAreaChart = dynamic(loadArea, {
  ssr: false,
  loading: () => <ChartFallback />,
});
