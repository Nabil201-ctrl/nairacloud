const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

/** "2026-09-24" → "24 Sep 2026". UTC so server and client render identically. */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(`${iso}T00:00:00Z`))
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

const relativeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "narrow" })

/** ISO timestamp → "just now" · "5m ago" · "3h ago" · "yesterday" · "4d ago", then a date. */
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return "just now"
  if (abs < 3600) return relativeFormatter.format(Math.round(seconds / 60), "minute")
  if (abs < 86_400) return relativeFormatter.format(Math.round(seconds / 3600), "hour")
  if (abs < 86_400 * 7) return relativeFormatter.format(Math.round(seconds / 86_400), "day")
  return formatDate(iso.slice(0, 10))
}

/** 74 → "1m 14s", 36 → "36s". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
}

const compactFormatter = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const numberFormatter = new Intl.NumberFormat("en")

/** 4120 → "4.1K", 2_400_000 → "2.4M". For axes, stats and anywhere space is tight. */
export function formatCompact(value: number): string {
  return compactFormatter.format(value)
}

/** 18420 → "18,420". */
export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

/** Decimal units, as plan limits are written: 8_400_000_000 → "8.4 GB". */
export function formatBytes(bytes: number, fractionDigits = 1): string {
  const units = ["B", "KB", "MB", "GB", "TB"]
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit++
  }
  return `${unit === 0 ? value : Number(value.toFixed(fractionDigits))} ${units[unit]}`
}

/** Take GB (fractional like 0.44) and auto-format: <1 GB → MB, else GB.
 * Makes small disk usage readable: 0.44 GB → "450.6 MB", 10 GB → "10.0 GB". */
export function formatStorageGB(gb: number, fractionDigits = 1): string {
  if (!Number.isFinite(gb) || gb < 0) return "—"
  if (gb < 1) return `${Number((gb * 1024).toFixed(fractionDigits))} MB`
  return `${Number(gb.toFixed(fractionDigits))} GB`
}

/** Take MB and auto-format: <1024 MB → MB, else GB. For memory usage. */
export function formatMemoryMB(mb: number, fractionDigits = 1): string {
  if (!Number.isFinite(mb) || mb < 0) return "—"
  if (mb < 1024) return `${Number(mb.toFixed(fractionDigits))} MB`
  return `${Number((mb / 1024).toFixed(fractionDigits))} GB`
}

/** Take MB and auto-format: <1 MB → KB, <1 GB → MB, else GB. For network traffic. */
export function formatNetworkMB(mb: number, fractionDigits = 1): string {
  if (!Number.isFinite(mb) || mb < 0) return "—"
  if (mb < 1) return `${Number((mb * 1024).toFixed(fractionDigits))} KB`
  if (mb < 1024) return `${Number(mb.toFixed(fractionDigits))} MB`
  return `${Number((mb / 1024).toFixed(fractionDigits))} GB`
}

/** 0.0731 → "7.3%". */
export function formatPercent(ratio: number, fractionDigits = 1): string {
  return `${Number((ratio * 100).toFixed(fractionDigits))}%`
}
