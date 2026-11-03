"use client"

import * as React from "react"
import { Scatter, ScatterChart, Tooltip, XAxis, YAxis, usePlotArea } from "recharts"

import { cn } from "@/lib/utils"
import { ChartContainer } from "@/components/ui/chart"

const LEVELS = [0.06, 0.16, 0.3, 0.5, 0.78]

type Cell = { x: number; y: number; value: number }

function opacityFor(value: number, max: number) {
  return LEVELS[Math.min(LEVELS.length - 1, Math.floor((value / max) * LEVELS.length))]
}

/**
 * A grid of intensities — traffic by weekday and hour, usage by month and day. Built on a
 * Recharts ScatterChart: one square per cell, shaded by value, with a tooltip on hover.
 * The busiest cell is outlined.
 */
export function Heatmap({
  rows,
  columns,
  values,
  format = String,
  columnTicks,
  className,
}: {
  /** Row labels, top to bottom ("Mon"…"Sun"). */
  rows: readonly string[]
  /** Column labels, used in the tooltip ("00:00"…"23:00"). */
  columns: readonly string[]
  /** values[row][column]. */
  values: readonly (readonly number[])[]
  format?: (value: number) => string
  /** Which column labels to print under the grid: index → label. */
  columnTicks?: Record<number, string>
  className?: string
}) {
  const cells = React.useMemo(
    () =>
      rows.flatMap((_, row) =>
        columns.map((_, column) => ({ x: column, y: row, value: values[row][column] ?? 0 })),
      ),
    [rows, columns, values],
  )

  const max = Math.max(1, ...cells.map((cell) => cell.value))
  const xTicks = columnTicks
    ? Object.keys(columnTicks).map(Number)
    : columns.map((_, index) => index)

  return (
    <div className={cn("grid gap-3", className)}>
      <ChartContainer
        config={{}}
        className="aspect-auto w-full"
        style={{ height: Math.max(160, rows.length * 30 + 32) }}
      >
        <ScatterChart margin={{ top: 6, right: 8, bottom: 18, left: 4 }}>
          <XAxis
            type="number"
            dataKey="x"
            domain={[-0.5, columns.length - 0.5]}
            ticks={xTicks}
            tickFormatter={(value) => columnTicks?.[value] ?? columns[value] ?? ""}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={[-0.5, rows.length - 0.5]}
            ticks={rows.map((_, index) => index)}
            tickFormatter={(value) => rows[value] ?? ""}
            tickLine={false}
            axisLine={false}
            width={40}
            reversed
          />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => (
              <HeatmapTooltip
                active={active}
                payload={payload}
                rows={rows}
                columns={columns}
                format={format}
              />
            )}
          />
          <Scatter
            data={cells}
            isAnimationActive={false}
            shape={(props) => (
              <HeatmapCell {...props} max={max} rowCount={rows.length} columnCount={columns.length} />
            )}
          />
        </ScatterChart>
      </ChartContainer>

      <div className="flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted-foreground">
        Lower
        {LEVELS.map((opacity) => (
          <span key={opacity} className="size-2.5 rounded-[3px] bg-foreground" style={{ opacity }} />
        ))}
        Higher
      </div>
    </div>
  )
}

function HeatmapCell({
  cx,
  cy,
  payload,
  max,
  rowCount,
  columnCount,
}: {
  cx?: number
  cy?: number
  payload?: Cell
  max: number
  rowCount: number
  columnCount: number
}) {
  const plot = usePlotArea()
  if (cx == null || cy == null || !payload || !plot) return null

  const gap = 2
  const width = Math.max(1, plot.width / columnCount - gap)
  const height = Math.max(1, plot.height / rowCount - gap)
  const peak = payload.value === max && max > 0

  return (
    <rect
      x={cx - width / 2}
      y={cy - height / 2}
      width={width}
      height={height}
      rx={2}
      fill="var(--foreground)"
      fillOpacity={opacityFor(payload.value, max)}
      className={cn(peak && "stroke-foreground")}
      strokeWidth={peak ? 1 : 0}
    />
  )
}

function HeatmapTooltip({
  active,
  payload,
  rows,
  columns,
  format,
}: {
  active?: boolean
  payload?: readonly { payload?: Cell }[]
  rows: readonly string[]
  columns: readonly string[]
  format: (value: number) => string
}) {
  const cell = payload?.[0]?.payload
  if (!active || !cell) return null

  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 text-xs backdrop-blur-md">
      <span className="text-foreground">
        {rows[cell.y]} {columns[cell.x]}
      </span>{" "}
      · <span className="font-medium text-foreground tabular-nums">{format(cell.value)}</span>
    </div>
  )
}
