import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

interface DateParts {
  readonly year: number
  readonly month: number
  readonly day: number
}

interface WallTime extends DateParts {
  readonly hour: number
  readonly minute: number
}

interface ZonedClock extends WallTime {
  readonly weekday: string
  readonly zoneName: string
}

const pad = (value: number, width = 2): string => String(value).padStart(width, "0")

const parseDateParts = (raw: string): DateParts => {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(raw.trim())
  if (match === null) throw new Error("The date must use YYYY-MM-DD.")
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(2000, month - 1, day))
  date.setUTCFullYear(year)
  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("The date is not a real calendar date.")
  }
  return { year, month, day }
}

const parseTimeParts = (raw: string): { readonly hour: number; readonly minute: number } => {
  const match = /^(\d{1,2}):(\d{2})$/u.exec(raw.trim())
  if (match === null) throw new Error("The time must use HH:mm, for example 15:00.")
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error("The time must be between 00:00 and 23:59.")
  }
  return { hour, minute }
}

const utcFromParts = (parts: WallTime): Date => {
  const date = new Date(Date.UTC(2000, parts.month - 1, parts.day, parts.hour, parts.minute))
  date.setUTCFullYear(parts.year)
  return date
}

const localTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

const zonedClock = (date: Date, zone: string): ZonedClock => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
    timeZoneName: "short",
  })
  const values = new Map<string, string>(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  )
  const number = (key: string): number => Number(values.get(key))
  const year = number("year")
  const month = number("month")
  const day = number("day")
  const hour = number("hour")
  const minute = number("minute")
  if (![year, month, day, hour, minute].every(Number.isFinite)) {
    throw new Error(`Could not read the clock in ${zone}.`)
  }
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: values.get("weekday") ?? "",
    zoneName: values.get("timeZoneName") ?? "",
  }
}

const validZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(0)
    return true
  } catch {
    return false
  }
}

const instantInZone = (wall: WallTime, zone: string): Date => {
  if (zone === "local") {
    const date = new Date(2000, wall.month - 1, wall.day, wall.hour, wall.minute)
    date.setFullYear(wall.year)
    if (
      date.getFullYear() !== wall.year ||
      date.getMonth() !== wall.month - 1 ||
      date.getDate() !== wall.day ||
      date.getHours() !== wall.hour ||
      date.getMinutes() !== wall.minute
    ) {
      throw new Error("That local time does not exist because of a daylight-saving change.")
    }
    return date
  }

  if (!validZone(zone)) throw new Error(`"${zone}" is not a known IANA time zone.`)

  const naive = utcFromParts(wall).getTime()
  let guess = naive
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const clock = zonedClock(new Date(guess), zone)
    const asUtc = utcFromParts(clock).getTime()
    const offset = asUtc - guess
    const next = naive - offset
    if (next === guess) break
    guess = next
  }
  const result = new Date(guess)
  const check = zonedClock(result, zone)
  if (
    check.year !== wall.year ||
    check.month !== wall.month ||
    check.day !== wall.day ||
    check.hour !== wall.hour ||
    check.minute !== wall.minute
  ) {
    throw new Error(`That time does not exist in ${zone} because of a daylight-saving change.`)
  }
  return result
}

const clockText = (date: Date, zone: string): string => {
  const clock = zonedClock(date, zone)
  return `${clock.weekday} ${clock.year}-${pad(clock.month)}-${pad(clock.day)} ${pad(clock.hour)}:${pad(clock.minute)} ${clock.zoneName}`.trim()
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const date = parseDateParts(values.date)
      const time = parseTimeParts(values.time)
      const wall: WallTime = { ...date, ...time }
      const localZone = localTimeZone()
      const sourceZone = values.sourceZone === "local" ? localZone : values.sourceZone
      const instant = instantInZone(wall, values.sourceZone)
      const sourceName = values.sourceZone === "local" ? `Local (${localZone})` : values.sourceZone

      if (values.mode === "world") {
        const worldRows: ReadonlyArray<{ readonly label: string; readonly zone: string }> = [
          { label: "UTC", zone: "UTC" },
          { label: "Los Angeles", zone: "America/Los_Angeles" },
          { label: "Chicago", zone: "America/Chicago" },
          { label: "New York", zone: "America/New_York" },
          { label: "London", zone: "Europe/London" },
          { label: "Berlin", zone: "Europe/Berlin" },
          { label: "Paris", zone: "Europe/Paris" },
          { label: "Dubai", zone: "Asia/Dubai" },
          { label: "Kolkata", zone: "Asia/Kolkata" },
          { label: "Singapore", zone: "Asia/Singapore" },
          { label: "Tokyo", zone: "Asia/Tokyo" },
          { label: "Sydney", zone: "Australia/Sydney" },
        ]
        return {
          primaryText: clockText(instant, "UTC"),
          blocks: [
            B.metric("UTC time", clockText(instant, "UTC"), {
              caption: `World clock for ${date.year}-${pad(date.month)}-${pad(date.day)} ${pad(time.hour)}:${pad(time.minute)} in ${sourceName}`,
            }),
            B.table(
              [{ label: "City" }, { label: "Local clock", align: "end" }],
              worldRows.map((row) => [row.label, clockText(instant, row.zone)]),
              { title: "Twelve world clocks", csvName: "world-clock.csv" },
            ),
          ],
        }
      }

      const extraZones = values.zones
        .split(",")
        .map((zone) => zone.trim())
        .filter((zone) => zone.length > 0)
      for (const zone of extraZones) {
        if (!validZone(zone)) throw new Error(`"${zone}" is not a known IANA time zone.`)
      }

      const rows: Array<{ readonly label: string; readonly zone: string }> = [
        { label: "UTC", zone: "UTC" },
        { label: "New York", zone: "America/New_York" },
        { label: "Berlin", zone: "Europe/Berlin" },
        { label: "Tokyo", zone: "Asia/Tokyo" },
        { label: `Local (${localZone})`, zone: localZone },
      ]
      const seen = new Set<string>()
      const table: Array<ReadonlyArray<string>> = []
      for (const row of rows) {
        seen.add(row.zone)
        table.push([row.label, clockText(instant, row.zone)])
      }
      for (const zone of extraZones) {
        if (seen.has(zone)) continue
        seen.add(zone)
        table.push([zone, clockText(instant, zone)])
      }

      return {
        primaryText: clockText(instant, sourceZone),
        blocks: [
          B.metric("Source instant", clockText(instant, sourceZone), {
            caption: `Written as ${date.year}-${pad(date.month)}-${pad(date.day)} ${pad(time.hour)}:${pad(time.minute)} in ${sourceName}`,
          }),
          B.table([{ label: "Zone" }, { label: "Local clock", align: "end" }], table, {
            csvName: "time-zones.csv",
          }),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the date and time.",
            cause instanceof Error ? cause.message : "The instant could not be mapped.",
          ),
        ],
      }
    }
  },
})
