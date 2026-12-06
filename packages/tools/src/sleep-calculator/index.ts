import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const clock = (minutes: number): string => {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`
}

const duration = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes))
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`
}

const parseClock = (value: string): number | undefined => {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/iu.exec(value.trim())
  if (match === null) return undefined
  const rawHours = Number(match[1])
  const minutes = Number(match[2])
  const meridiem = match[3]?.toLowerCase()
  if (!Number.isInteger(rawHours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return undefined
  }
  if (meridiem === "am" || meridiem === "pm") {
    if (rawHours < 1 || rawHours > 12) return undefined
    const hours = (rawHours % 12) + (meridiem === "pm" ? 12 : 0)
    return hours * 60 + minutes
  }
  if (rawHours < 0 || rawHours > 23) return undefined
  return rawHours * 60 + minutes
}

const invalid = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const mode = values.mode === "bedtime" ? "bedtime" : "wake"
    const wake = parseClock(values.wakeTime)
    const bed = parseClock(values.bedtime)
    const target = mode === "bedtime" ? bed : wake
    if (target === undefined) {
      return invalid(
        "Check the time.",
        mode === "bedtime"
          ? "Enter a bedtime as HH:MM, for example 23:00."
          : "Enter a wake time as HH:MM, for example 07:00.",
      )
    }
    if (!Number.isInteger(values.cycles) || values.cycles < 1 || values.cycles > 12) {
      return invalid("Check the cycles.", "Target cycles must be a whole number between 1 and 12.")
    }

    const cycles = values.cycles
    const cycleList = [...new Set([4, 5, 6, cycles])].toSorted((left, right) => left - right)
    const column = mode === "bedtime" ? "Wake" : "Bedtime"
    const shiftedFor = (count: number): number => {
      const sleepMinutes = count * 90
      return mode === "bedtime" ? target + 15 + sleepMinutes : target - 15 - sleepMinutes
    }
    const rows = cycleList.map((count) => {
      const marker = count === cycles ? " ←" : ""
      return [
        String(count),
        duration(count * 90),
        `${clock(shiftedFor(count))}${marker}`,
      ] as const
    })
    const targetClock = clock(shiftedFor(cycles))
    const targetTime = clock(target)
    const label = mode === "bedtime" ? "Wake time" : "Bedtime"

    return {
      primaryText:
        mode === "bedtime"
          ? `Wake ${targetClock} after a ${targetTime} bedtime`
          : `Bedtime ${targetClock} for a ${targetTime} wake`,
      blocks: [
        B.metric(label, targetClock, {
          caption: `${targetTime} ${mode === "bedtime" ? "bedtime" : "wake"} · ${cycles} cycles · 15 min to fall asleep`,
        }),
        B.table(["Cycles", "Sleep", column], rows),
        B.notice(
          "info",
          "Cycles average 90 minutes.",
          "The 15-minute buffer is time to fall asleep, not sleep. A planning estimate, not medical advice.",
        ),
      ],
    }
  },
})
