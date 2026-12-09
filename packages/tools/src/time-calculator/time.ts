/** Time parsing and formatting for the time calculator. */

const MAX_SECONDS = 1_000_000_000

const pad = (value: number, width = 2): string => String(value).padStart(width, "0")

const check = (seconds: number): number => {
  if (!Number.isFinite(seconds)) throw new Error("The time must be a finite value.")
  if (Math.abs(seconds) > MAX_SECONDS) {
    throw new Error("The time is larger than this page accepts.")
  }
  return seconds
}

export const parseDuration = (raw: string): number => {
  const text = raw.trim()
  if (text.length === 0) throw new Error("Enter a time or duration.")
  const clock = /^([+-]?)(\d{1,7}):([0-5]\d)(?::([0-5]\d))?$/u.exec(text)
  if (clock !== null) {
    const sign = clock[1] === "-" ? -1 : 1
    const seconds = Number(clock[2]) * 3600 + Number(clock[3]) * 60 + Number(clock[4] ?? "0")
    return check(sign * seconds)
  }

  const written =
    /^([+-]?)\s*(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?$/u.exec(
      text,
    )
  if (written === null) {
    throw new Error("Use H:MM:SS, MM:SS or a duration such as 1h 30m.")
  }
  if (written[2] === undefined && written[3] === undefined && written[4] === undefined) {
    throw new Error("Add an h, m or s unit to the duration.")
  }
  const sign = written[1] === "-" ? -1 : 1
  const seconds =
    Number(written[2] ?? "0") * 3600 + Number(written[3] ?? "0") * 60 + Number(written[4] ?? "0")
  return check(sign * seconds)
}

export const parseClock = (raw: string): number => {
  const text = raw.trim()
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/u.exec(text)
  if (match === null)
    throw new Error("A clock time must use HH:MM or HH:MM:SS, from 00:00 to 23:59.")
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] ?? "0")
}

export const formatDuration = (raw: number): string => {
  const rounded = Math.round(check(raw))
  const sign = rounded < 0 ? "-" : ""
  const absolute = Math.abs(rounded)
  const hours = Math.floor(absolute / 3600)
  const minutes = Math.floor((absolute % 3600) / 60)
  const rest = absolute % 60
  return `${sign}${hours}:${pad(minutes)}:${pad(rest)}`
}

export const formatClock = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  return `${pad(hours)}:${pad(minutes)}:${pad(rest)}`
}

export const decimalHours = (seconds: number): number => seconds / 3600

export const decimalMinutes = (seconds: number): number => seconds / 60
