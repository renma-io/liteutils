import { fmt } from "@liteutils/toolkit"
import { timecode } from "../_shared/media.ts"

export interface VideoFacts {
  readonly name: string
  readonly size: number
  readonly mime: string
  readonly duration: number
  readonly width: number
  readonly height: number
}

const gcd = (left: number, right: number): number =>
  right === 0 ? Math.max(1, left) : gcd(right, left % right)

export const aspectLabel = (width: number, height: number): string => {
  const left = Math.max(1, Math.round(width))
  const right = Math.max(1, Math.round(height))
  const divisor = gcd(left, right)
  return `${left / divisor}:${right / divisor}`
}

export const timingPoints = (duration: number): ReadonlyArray<string> => {
  if (!Number.isFinite(duration) || duration <= 0) return []
  const last = Math.max(0, duration - 0.05)
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => timecode(last * fraction))
}

export const describeVideo = (
  facts: VideoFacts,
  includeTimes: boolean,
): { readonly text: string; readonly timings: ReadonlyArray<string> } => {
  const duration = Math.max(0, facts.duration)
  const timings = includeTimes ? timingPoints(duration) : []
  const lines = [
    `File: ${facts.name}`,
    `Type: ${facts.mime || "video"}`,
    `Size: ${fmt.bytes(facts.size)}`,
    `Duration: ${duration.toFixed(1)} s (${timecode(duration)})`,
    `Frame: ${Math.round(facts.width)} × ${Math.round(facts.height)} px`,
    `Aspect: ${aspectLabel(facts.width, facts.height)}`,
    ...(timings.length > 0 ? [`Timings: ${timings.join(" · ")}`] : []),
    "Read locally in this tab; nothing was uploaded.",
  ]
  return { text: lines.join("\n"), timings }
}
