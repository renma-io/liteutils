/**
 * Number, currency, percent, byte-size and duration formatting.
 *
 * `number`, `currency` and `bytes` are copies of the helpers in the frozen
 * legacy `packages/tools-catalog/src/impl/core.ts`, so ported tools keep the
 * same output. That file stays untouched until Phase 9.
 */

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const formatNumber = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits === 0 ? 0 : undefined,
  }).format(value)

export const formatCurrency = (value: number, currency = "USD"): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value)

/** `value` is a fraction: 0.07 → "7%". */
export const formatPercent = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    style: "percent",
    maximumFractionDigits: digits,
  }).format(value)

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${round(bytes / 1024, 1)} KB`
  return `${round(bytes / (1024 * 1024), 2)} MB`
}

export const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min"
  const total = Math.max(1, Math.round(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${total} sec`
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`
}

export const fmt = {
  number: formatNumber,
  currency: formatCurrency,
  percent: formatPercent,
  bytes: formatBytes,
  duration: formatDuration,
} as const
