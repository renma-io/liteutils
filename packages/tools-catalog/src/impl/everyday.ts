import type { ToolModule } from "../index.ts"
import {
  bytesFromBase64,
  defineGeneratorTool,
  defineTool,
  fail,
  optionBoolean,
  optionNumber,
  optionString,
} from "./core.ts"

/**
 * Everyday is the drawer of small, exact answers: conversions, dates, a random
 * pick, and two QR tools. Everything runs against local values; the QR code and
 * scanner libraries are loaded only when their tool is used.
 */

const pad = (value: number, width = 2): string => String(value).padStart(width, "0")

const trimZeros = (value: string): string =>
  value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value

/** Compact display without exponent noise for ordinary conversions. */
const display = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return String(value)
  const safe = Object.is(value, -0) ? 0 : value
  if (safe !== 0 && (Math.abs(safe) >= 1e12 || Math.abs(safe) < 1e-7)) {
    return trimZeros(safe.toExponential(6))
  }
  return trimZeros(safe.toFixed(digits))
}

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

const numericOption = (
  input: Parameters<ToolModule["run"]>[0],
  key: string,
  label: string,
): number => {
  const raw = optionString(input, key, "").trim().replaceAll(",", "")
  if (raw.length === 0) return fail(`Enter ${label}.`)
  const value = Number(raw)
  if (!Number.isFinite(value)) return fail(`${label} must be a number.`)
  return value
}

const integerOption = (
  input: Parameters<ToolModule["run"]>[0],
  key: string,
  label: string,
): number => {
  const value = numericOption(input, key, label)
  if (!Number.isInteger(value)) return fail(`${label} must be a whole number.`)
  return value
}

/* ------------------------------------------------------------------ units */

interface UnitDefinition {
  readonly label: string
  readonly symbol: string
  readonly factor: number
}

const units = (
  definitions: ReadonlyArray<readonly [string, string, string, number]>,
): Readonly<Record<string, UnitDefinition>> =>
  Object.fromEntries(
    definitions.map(([key, label, symbol, factor]) => [key, { label, symbol, factor }]),
  )

const LENGTH_UNITS = units([
  ["mm", "Millimetre", "mm", 0.001],
  ["cm", "Centimetre", "cm", 0.01],
  ["m", "Metre", "m", 1],
  ["km", "Kilometre", "km", 1000],
  ["in", "Inch", "in", 0.0254],
  ["ft", "Foot", "ft", 0.3048],
  ["yd", "Yard", "yd", 0.9144],
  ["mi", "Mile", "mi", 1609.344],
  ["nmi", "Nautical mile", "nmi", 1852],
])

const MASS_UNITS = units([
  ["mg", "Milligram", "mg", 0.000001],
  ["g", "Gram", "g", 0.001],
  ["kg", "Kilogram", "kg", 1],
  ["t", "Metric tonne", "t", 1000],
  ["oz", "Ounce", "oz", 0.028349523125],
  ["lb", "Pound", "lb", 0.45359237],
  ["st", "Stone", "st", 6.35029318],
])

const TEMPERATURE_UNITS: Readonly<Record<string, UnitDefinition>> = {
  c: { label: "Celsius", symbol: "°C", factor: 1 },
  f: { label: "Fahrenheit", symbol: "°F", factor: 1 },
  k: { label: "Kelvin", symbol: "K", factor: 1 },
}

const AREA_UNITS = units([
  ["mm2", "Square millimetre", "mm²", 0.000001],
  ["cm2", "Square centimetre", "cm²", 0.0001],
  ["m2", "Square metre", "m²", 1],
  ["km2", "Square kilometre", "km²", 1000000],
  ["ha", "Hectare", "ha", 10000],
  ["in2", "Square inch", "in²", 0.00064516],
  ["ft2", "Square foot", "ft²", 0.09290304],
  ["yd2", "Square yard", "yd²", 0.83612736],
  ["acre", "Acre", "acre", 4046.8564224],
])

const VOLUME_UNITS = units([
  ["ml", "Millilitre", "ml", 0.001],
  ["l", "Litre", "L", 1],
  ["m3", "Cubic metre", "m³", 1000],
  ["tsp", "Teaspoon (US)", "tsp", 0.00492892159375],
  ["tbsp", "Tablespoon (US)", "tbsp", 0.01478676478125],
  ["cup", "Cup (US)", "cup", 0.2365882365],
  ["floz", "Fluid ounce (US)", "fl oz", 0.0295735295625],
  ["pint", "Pint (US)", "pt", 0.473176473],
  ["quart", "Quart (US)", "qt", 0.946352946],
  ["gallon", "Gallon (US)", "gal", 3.785411784],
])

const SPEED_UNITS = units([
  ["mps", "Metre per second", "m/s", 1],
  ["kmh", "Kilometre per hour", "km/h", 1 / 3.6],
  ["mph", "Mile per hour", "mph", 0.44704],
  ["knot", "Knot", "kn", 0.5144444444444445],
  ["fps", "Foot per second", "ft/s", 0.3048],
])

const PRESSURE_UNITS = units([
  ["pa", "Pascal", "Pa", 1],
  ["kpa", "Kilopascal", "kPa", 1000],
  ["bar", "Bar", "bar", 100000],
  ["psi", "Pound per square inch", "psi", 6894.757293168],
  ["atm", "Atmosphere", "atm", 101325],
  ["mmhg", "Millimetre of mercury", "mmHg", 133.322387415],
])

const ENERGY_UNITS = units([
  ["j", "Joule", "J", 1],
  ["kj", "Kilojoule", "kJ", 1000],
  ["cal", "Calorie", "cal", 4.184],
  ["kcal", "Kilocalorie", "kcal", 4184],
  ["wh", "Watt-hour", "Wh", 3600],
  ["kwh", "Kilowatt-hour", "kWh", 3600000],
  ["btu", "British thermal unit", "BTU", 1055.05585262],
])

const POWER_UNITS = units([
  ["w", "Watt", "W", 1],
  ["kw", "Kilowatt", "kW", 1000],
  ["hp", "Mechanical horsepower", "hp", 745.6998715822702],
  ["btuh", "BTU per hour", "BTU/h", 0.2930710701722222],
])

const DATA_UNITS = units([
  ["bit", "Bit", "bit", 0.125],
  ["byte", "Byte", "B", 1],
  ["kb", "Kilobyte (1000 B)", "KB", 1000],
  ["mb", "Megabyte (1000² B)", "MB", 1000000],
  ["gb", "Gigabyte (1000³ B)", "GB", 1000000000],
  ["tb", "Terabyte (1000⁴ B)", "TB", 1000000000000],
  ["kib", "Kibibyte (1024 B)", "KiB", 1024],
  ["mib", "Mebibyte (1024² B)", "MiB", 1048576],
  ["gib", "Gibibyte (1024³ B)", "GiB", 1073741824],
  ["tib", "Tebibyte (1024⁴ B)", "TiB", 1099511627776],
])

const UNIT_GROUPS: Readonly<Record<string, Readonly<Record<string, UnitDefinition>>>> = {
  length: LENGTH_UNITS,
  mass: MASS_UNITS,
  temperature: TEMPERATURE_UNITS,
  area: AREA_UNITS,
  volume: VOLUME_UNITS,
  speed: SPEED_UNITS,
  pressure: PRESSURE_UNITS,
  energy: ENERGY_UNITS,
  power: POWER_UNITS,
  data: DATA_UNITS,
}

const toCelsius = (value: number, unit: string): number => {
  if (unit === "f") return ((value - 32) * 5) / 9
  if (unit === "k") return value - 273.15
  return value
}

const fromCelsius = (value: number, unit: string): number => {
  if (unit === "f") return (value * 9) / 5 + 32
  if (unit === "k") return value + 273.15
  return value
}

const unitConverter = defineGeneratorTool(
  "unit-converter",
  (input) => {
    const category = optionString(input, "category", "length")
    const group = UNIT_GROUPS[category]
    if (group === undefined) return fail("Choose a supported unit category.")
    const value = numericOption(input, "value", "the value")
    const fromKey = optionString(input, "fromUnit", "m")
    const toKey = optionString(input, "toUnit", "ft")
    const from = group[fromKey]
    const to = group[toKey]
    if (from === undefined || to === undefined) {
      return fail("The from and to units must belong to the selected category.")
    }

    const converted =
      category === "temperature"
        ? fromCelsius(toCelsius(value, fromKey), toKey)
        : (value * from.factor) / to.factor

    const rows = Object.entries(group).map(([key, unit]) => {
      const amount =
        category === "temperature"
          ? fromCelsius(toCelsius(value, fromKey), key)
          : (value * from.factor) / unit.factor
      return `${unit.label.padEnd(24)} ${display(amount)} ${unit.symbol}`
    })

    return [
      `${display(value)} ${from.symbol} = ${display(converted)} ${to.symbol}`,
      "",
      `${category[0]?.toUpperCase() ?? ""}${category.slice(1)} conversions`,
      ...rows,
    ].join("\n")
  },
  "Converted",
)

/* -------------------------------------------------------------- time zones */

interface DateParts {
  readonly year: number
  readonly month: number
  readonly day: number
}

interface WallTime extends DateParts {
  readonly hour: number
  readonly minute: number
}

const parseDateParts = (raw: string, label: string): DateParts => {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim())
  if (match === null) return fail(`${label} must use YYYY-MM-DD.`)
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
    return fail(`${label} is not a real calendar date.`)
  }
  return { year, month, day }
}

const parseTimeParts = (raw: string): { readonly hour: number; readonly minute: number } => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim())
  if (match === null) return fail("The time must use HH:mm, for example 15:00.")
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return fail("The time must be between 00:00 and 23:59.")
  }
  return { hour, minute }
}

const utcFromParts = (parts: WallTime): Date => {
  const date = new Date(Date.UTC(2000, parts.month - 1, parts.day, parts.hour, parts.minute))
  date.setUTCFullYear(parts.year)
  return date
}

const isoDate = (parts: DateParts): string => `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`

const localTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

interface ZonedClock extends WallTime {
  readonly weekday: string
  readonly zoneName: string
}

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
    return fail(`Could not read the clock in ${zone}.`)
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
      return fail("That local time does not exist because of a daylight-saving change.")
    }
    return date
  }

  const target = zone
  if (!validZone(target)) return fail(`"${target}" is not a known IANA time zone.`)

  const naive = utcFromParts(wall).getTime()
  let guess = naive
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const clock = zonedClock(new Date(guess), target)
    const asUtc = utcFromParts(clock).getTime()
    const offset = asUtc - guess
    const next = naive - offset
    if (next === guess) break
    guess = next
  }
  const result = new Date(guess)
  const check = zonedClock(result, target)
  if (
    check.year !== wall.year ||
    check.month !== wall.month ||
    check.day !== wall.day ||
    check.hour !== wall.hour ||
    check.minute !== wall.minute
  ) {
    return fail(`That time does not exist in ${target} because of a daylight-saving change.`)
  }
  return result
}

const clockText = (date: Date, zone: string): string => {
  const clock = zonedClock(date, zone)
  return `${clock.weekday} ${clock.year}-${pad(clock.month)}-${pad(clock.day)} ${pad(clock.hour)}:${pad(clock.minute)} ${clock.zoneName}`.trim()
}

const timezoneConverter = defineGeneratorTool(
  "timezone-converter",
  (input) => {
    const dateText = optionString(input, "date", "")
    const timeText = optionString(input, "time", "")
    const sourceZone = optionString(input, "sourceZone", "UTC")
    const date = parseDateParts(dateText, "The date")
    const time = parseTimeParts(timeText)
    const wall: WallTime = { ...date, ...time }
    const instant = instantInZone(wall, sourceZone)

    const sourceClock = zonedClock(instant, sourceZone === "local" ? localTimeZone() : sourceZone)
    const sourceName = sourceZone === "local" ? `Local (${localTimeZone()})` : sourceZone

    const localZone = localTimeZone()
    const rows: Array<{ readonly label: string; readonly zone: string }> = [
      { label: "UTC", zone: "UTC" },
      { label: "New York", zone: "America/New_York" },
      { label: "Berlin", zone: "Europe/Berlin" },
      { label: "Tokyo", zone: "Asia/Tokyo" },
      { label: `Local (${localZone})`, zone: localZone },
    ]

    const extraZones = optionString(input, "zones", "")
      .split(",")
      .map((zone) => zone.trim())
      .filter((zone) => zone.length > 0)
    for (const zone of extraZones) {
      if (!validZone(zone)) return fail(`"${zone}" is not a known IANA time zone.`)
    }

    const seen = new Set<string>()
    const table = rows.map((row) => {
      seen.add(row.zone)
      return `${row.label.padEnd(28)} ${clockText(instant, row.zone)}`
    })
    for (const zone of extraZones) {
      if (seen.has(zone)) continue
      seen.add(zone)
      table.push(`${zone.padEnd(28)} ${clockText(instant, zone)}`)
    }

    return [
      `Instant: ${clockText(instant, sourceZone === "local" ? localZone : sourceZone)}`,
      `Written as: ${isoDate(date)} ${pad(time.hour)}:${pad(time.minute)} in ${sourceName}`,
      "",
      "Zone".padEnd(28) + " Local clock",
      ...table,
      "",
      `Source weekday: ${sourceClock.weekday}`,
    ].join("\n")
  },
  "Mapped",
)

/* ---------------------------------------------------------------- bases */

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"

const digitValue = (character: string): number => {
  const index = DIGITS.indexOf(character.toLowerCase())
  return index
}

const parseBigInt = (raw: string, base: number): bigint => {
  let text = raw.trim().replaceAll("_", "").replaceAll(" ", "")
  if (text.length === 0) return fail("Enter a number to convert.")
  let negative = false
  if (text.startsWith("-")) {
    negative = true
    text = text.slice(1)
  } else if (text.startsWith("+")) {
    text = text.slice(1)
  }
  if (text.length === 0) return fail("Enter the digits after the sign.")

  const prefix = text.slice(0, 2).toLowerCase()
  if (
    (base === 16 && prefix === "0x") ||
    (base === 2 && prefix === "0b") ||
    (base === 8 && prefix === "0o")
  ) {
    text = text.slice(2)
  }
  if (text.length === 0) return fail("Enter the digits after the prefix.")

  let result = 0n
  const radix = BigInt(base)
  for (const character of text) {
    const digit = digitValue(character)
    if (digit < 0 || digit >= base) {
      return fail(`"${character}" is not a digit in base ${base}.`)
    }
    result = result * radix + BigInt(digit)
  }
  return negative ? -result : result
}

const formatBigInt = (value: bigint, base: number): string => {
  if (value === 0n) return "0"
  const negative = value < 0n
  let rest = negative ? -value : value
  const radix = BigInt(base)
  let output = ""
  while (rest > 0n) {
    const digit = Number(rest % radix)
    output = (DIGITS[digit] ?? "0") + output
    rest /= radix
  }
  return negative ? `-${output}` : output
}

const numberBaseConverter = defineGeneratorTool(
  "number-base-converter",
  (input) => {
    const raw = optionString(input, "value", "255")
    const fromBase = integerOption(input, "fromBase", "The from base")
    const toBase = integerOption(input, "toBase", "The to base")
    if (fromBase < 2 || fromBase > 36) return fail("The from base must be between 2 and 36.")
    if (toBase < 2 || toBase > 36) return fail("The to base must be between 2 and 36.")
    const value = parseBigInt(raw, fromBase)
    const output = formatBigInt(value, toBase)

    const common = [2, 8, 10, 16]
    const rows = common.map(
      (base) => `Base ${String(base).padStart(2)}  ${formatBigInt(value, base)}`,
    )

    return [
      `${raw.trim()} (base ${fromBase}) = ${output} (base ${toBase})`,
      "",
      `Decimal: ${formatBigInt(value, 10)}`,
      `Binary:  ${formatBigInt(value, 2)}`,
      `Octal:   ${formatBigInt(value, 8)}`,
      `Hex:     ${formatBigInt(value, 16)}`,
      "",
      "Common bases",
      ...rows,
    ].join("\n")
  },
  "Shifted",
)

/* --------------------------------------------------------------- roman */

const ROMAN_VALUES: ReadonlyArray<readonly [number, string]> = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
]

const toRoman = (value: number): string => {
  let rest = value
  let output = ""
  for (const [amount, numeral] of ROMAN_VALUES) {
    while (rest >= amount) {
      output += numeral
      rest -= amount
    }
  }
  return output
}

const fromRoman = (raw: string): number => {
  const text = raw.trim().toUpperCase()
  if (text.length === 0) return fail("Enter a Roman numeral.")
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }
  let total = 0
  let previous = 0
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const character = text.charAt(index)
    const value = values[character]
    if (value === undefined) return fail(`"${character}" is not a Roman numeral.`)
    if (value < previous) total -= value
    else {
      total += value
      previous = value
    }
  }
  return total
}

const romanNumeralConverter = defineGeneratorTool(
  "roman-numeral-converter",
  (input) => {
    const mode = optionString(input, "mode", "number-to-roman")
    const raw = optionString(input, "value", "2026").trim()
    if (mode === "roman-to-number") {
      const value = fromRoman(raw)
      if (value < 1 || value > 3999) return fail("Roman numerals here cover 1 to 3999.")
      const canonical = toRoman(value)
      if (canonical !== raw.toUpperCase()) {
        return fail(`That is not the standard form. ${value} is written ${canonical}.`)
      }
      return [
        `${raw.toUpperCase()} = ${value}`,
        "",
        "Range: 1–3999. Standard subtractive form.",
      ].join("\n")
    }

    const match = /^\d+$/.exec(raw)
    if (match === null) return fail("Enter a whole number from 1 to 3999.")
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value < 1 || value > 3999) {
      return fail("Roman numerals here cover 1 to 3999.")
    }
    const numeral = toRoman(value)
    return [`${value} = ${numeral}`, "", "Range: 1–3999. Standard subtractive form."].join("\n")
  },
  "Converted",
)

/* ---------------------------------------------------------------- fuel */

const FUEL_UNITS = ["us-mpg", "uk-mpg", "l-100km", "km-l"] as const
type FuelUnit = (typeof FUEL_UNITS)[number]

const FUEL_LABELS: Readonly<Record<FuelUnit, string>> = {
  "us-mpg": "US mpg",
  "uk-mpg": "UK mpg",
  "l-100km": "L/100 km",
  "km-l": "km/L",
}

const isFuelUnit = (value: string): value is FuelUnit => FUEL_UNITS.some((unit) => unit === value)

const fuelEconomyConverter = defineGeneratorTool(
  "fuel-economy-converter",
  (input) => {
    const value = numericOption(input, "value", "the consumption")
    const fromRaw = optionString(input, "fromUnit", "us-mpg")
    if (!isFuelUnit(fromRaw)) return fail("Choose a supported fuel economy unit.")
    if (value <= 0) return fail("Consumption must be greater than zero.")

    let litresPer100: number
    switch (fromRaw) {
      case "us-mpg":
        litresPer100 = 235.214583 / value
        break
      case "uk-mpg":
        litresPer100 = 282.480936 / value
        break
      case "l-100km":
        litresPer100 = value
        break
      case "km-l":
        litresPer100 = 100 / value
        break
    }

    const usMpg = 235.214583 / litresPer100
    const ukMpg = 282.480936 / litresPer100
    const kmPerLitre = 100 / litresPer100

    const distance = Math.max(0, optionNumber(input, "distance", 0))
    const fuelPrice = Math.max(0, optionNumber(input, "fuelPrice", 0))
    const distanceUnit = optionString(input, "distanceUnit", "km")
    const priceUnit = optionString(input, "priceUnit", "liter")
    const kilometres = distanceUnit === "mi" ? distance * 1.609344 : distance
    const litres = (litresPer100 / 100) * kilometres
    const pricePerLitre =
      priceUnit === "us-gallon"
        ? fuelPrice / 3.785411784
        : priceUnit === "uk-gallon"
          ? fuelPrice / 4.54609
          : fuelPrice

    const trip: Array<string> = []
    if (kilometres > 0) {
      trip.push(`Trip fuel: ${display(litres, 2)} L for ${display(kilometres, 2)} km`)
      if (pricePerLitre > 0) {
        trip.push(`Trip cost: ${display(litres * pricePerLitre, 2)} (in your price unit)`)
      }
    } else if (fuelPrice > 0) {
      trip.push("Add a trip distance to estimate the cost.")
    }

    return [
      `${display(value)} ${FUEL_LABELS[fromRaw]} = ${display(litresPer100, 2)} L/100 km`,
      "",
      `US mpg:   ${display(usMpg, 2)}`,
      `UK mpg:   ${display(ukMpg, 2)}`,
      `L/100 km: ${display(litresPer100, 2)}`,
      `km/L:     ${display(kmPerLitre, 2)}`,
      ...(trip.length === 0 ? [] : ["", ...trip]),
    ].join("\n")
  },
  "Converted",
)

/* ----------------------------------------------------------- typography */

const TYPOGRAPHY_UNITS = ["px", "rem", "em", "pt", "percent"] as const
type TypographyUnit = (typeof TYPOGRAPHY_UNITS)[number]

const isTypographyUnit = (value: string): value is TypographyUnit =>
  TYPOGRAPHY_UNITS.some((unit) => unit === value)

const typographyConverter = defineGeneratorTool(
  "typography-converter",
  (input) => {
    const value = numericOption(input, "value", "the value")
    const fromRaw = optionString(input, "fromUnit", "px")
    const toRaw = optionString(input, "toUnit", "rem")
    if (!isTypographyUnit(fromRaw) || !isTypographyUnit(toRaw)) {
      return fail("Choose a supported typography unit.")
    }
    const rootSize = Math.max(0.01, optionNumber(input, "rootSize", 16))
    const parentSize = Math.max(0.01, optionNumber(input, "parentSize", 16))

    const toPixels = (amount: number, unit: TypographyUnit): number => {
      switch (unit) {
        case "px":
          return amount
        case "rem":
          return amount * rootSize
        case "em":
          return amount * parentSize
        case "pt":
          return (amount * 96) / 72
        case "percent":
          return (amount / 100) * parentSize
        default:
          return fail("Choose a supported typography unit.")
      }
    }

    const fromPixels = (pixels: number, unit: TypographyUnit): number => {
      switch (unit) {
        case "px":
          return pixels
        case "rem":
          return pixels / rootSize
        case "em":
          return pixels / parentSize
        case "pt":
          return (pixels * 72) / 96
        case "percent":
          return (pixels / parentSize) * 100
        default:
          return fail("Choose a supported typography unit.")
      }
    }

    const pixels = toPixels(value, fromRaw)
    const converted = fromPixels(pixels, toRaw)

    return [
      `${display(value)} ${fromRaw} = ${display(converted)} ${toRaw}`,
      "",
      `Root size: ${display(rootSize)} px · parent size: ${display(parentSize)} px`,
      "",
      `px:      ${display(fromPixels(pixels, "px"))} px`,
      `rem:     ${display(fromPixels(pixels, "rem"))} rem`,
      `em:      ${display(fromPixels(pixels, "em"))} em`,
      `pt:      ${display(fromPixels(pixels, "pt"))} pt`,
      `percent: ${display(fromPixels(pixels, "percent"))}%`,
    ].join("\n")
  },
  "Converted",
)

/* ---------------------------------------------------------------- dates */

const DAY_MS = 86400000

const dateOnly = (parts: DateParts): Date => {
  const date = new Date(Date.UTC(2000, parts.month - 1, parts.day))
  date.setUTCFullYear(parts.year)
  return date
}

const daysBetween = (start: Date, end: Date): number =>
  Math.round((end.getTime() - start.getTime()) / DAY_MS)

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate()

const addMonthsClamped = (parts: DateParts, months: number): DateParts => {
  const total = parts.year * 12 + (parts.month - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  return { year, month, day: Math.min(parts.day, daysInMonth(year, month)) }
}

interface DateDifference {
  readonly years: number
  readonly months: number
  readonly day: number
  readonly totalDays: number
}

const differenceParts = (earlier: DateParts, later: DateParts): DateDifference => {
  let years = later.year - earlier.year
  let cursor = addMonthsClamped(earlier, years * 12)
  if (dateOnly(cursor) > dateOnly(later)) {
    years -= 1
    cursor = addMonthsClamped(earlier, years * 12)
  }
  let months = 0
  while (months < 11) {
    const next = addMonthsClamped(cursor, months + 1)
    if (dateOnly(next) > dateOnly(later)) break
    months += 1
  }
  cursor = addMonthsClamped(cursor, months)
  const totalDays = daysBetween(dateOnly(cursor), dateOnly(later))
  return {
    years,
    months,
    day: totalDays,
    totalDays: daysBetween(dateOnly(earlier), dateOnly(later)),
  }
}

const businessDaysBetween = (start: Date, end: Date): number => {
  const total = daysBetween(start, end)
  if (total <= 0) return 0
  const fullWeeks = Math.floor(total / 7)
  let count = fullWeeks * 5
  const startDay = start.getUTCDay()
  for (let offset = 1; offset <= total % 7; offset += 1) {
    const weekday = (startDay + offset) % 7
    if (weekday !== 0 && weekday !== 6) count += 1
  }
  return count
}

const dateDifference = defineGeneratorTool(
  "date-difference",
  (input) => {
    const startText = optionString(input, "start", "")
    const endText = optionString(input, "end", "")
    const start = parseDateParts(startText, "The start date")
    const end = parseDateParts(endText, "The end date")
    const forward = dateOnly(start) <= dateOnly(end)
    const earlier = forward ? start : end
    const later = forward ? end : start
    const difference = differenceParts(earlier, later)
    const early = dateOnly(earlier)
    const late = dateOnly(later)
    const total = daysBetween(early, late)
    const weeks = Math.floor(total / 7)
    const remainder = total % 7

    return [
      `${isoDate(start)} → ${isoDate(end)}${forward ? "" : " (reversed)"}`,
      "",
      `Calendar: ${countLabel(difference.years, "year")}, ${countLabel(
        difference.months,
        "month",
      )}, ${countLabel(difference.day, "day")}`,
      `Weeks: ${countLabel(weeks, "week")}, ${countLabel(remainder, "day")}`,
      `Total days: ${total}`,
      ...(optionBoolean(input, "businessDays", true)
        ? [`Business days (Mon–Fri): ${businessDaysBetween(early, late)}`]
        : []),
    ].join("\n")
  },
  "Compared",
)

const todayParts = (): DateParts => {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
}

const nextBirthday = (birth: DateParts, asOf: DateParts): DateParts => {
  let candidate: DateParts = {
    year: asOf.year,
    month: birth.month,
    day: Math.min(birth.day, daysInMonth(asOf.year, birth.month)),
  }
  if (dateOnly(candidate) < dateOnly(asOf)) {
    candidate = {
      year: asOf.year + 1,
      month: birth.month,
      day: Math.min(birth.day, daysInMonth(asOf.year + 1, birth.month)),
    }
  }
  return candidate
}

const ageCalculator = defineGeneratorTool(
  "age-calculator",
  (input) => {
    const birth = parseDateParts(optionString(input, "birthDate", ""), "The birth date")
    const asOfText = optionString(input, "asOf", "").trim()
    const asOf = asOfText.length === 0 ? todayParts() : parseDateParts(asOfText, "The as-of date")
    if (dateOnly(birth) > dateOnly(asOf)) {
      return fail("The as-of date must be on or after the birth date.")
    }

    const age = differenceParts(birth, asOf)
    const next = nextBirthday(birth, asOf)
    const daysUntil = daysBetween(dateOnly(asOf), dateOnly(next))
    const totalDays = daysBetween(dateOnly(birth), dateOnly(asOf))

    return [
      `Born: ${isoDate(birth)} · as of ${isoDate(asOf)}`,
      "",
      `Age: ${countLabel(age.years, "year")}, ${countLabel(age.months, "month")}, ${countLabel(
        age.day,
        "day",
      )}`,
      `Short: ${age.years}y ${age.months}m ${age.day}d`,
      `Total: ${countLabel(totalDays, "day")} · ${countLabel(Math.floor(totalDays / 7), "week")}`,
      "",
      daysUntil === 0
        ? `Next birthday: today (${isoDate(next)})`
        : `Next birthday: ${isoDate(next)} (${daysUntil} days)`,
      birth.month === 2 && birth.day === 29 && daysInMonth(next.year, 2) === 28
        ? "Born on 29 February; non-leap years use 28 February."
        : "",
    ]
      .filter((line) => line.length > 0)
      .join("\n")
  },
  "Calculated",
)

/* ------------------------------------------------------------ percentage */

const percentText = (value: number): string => `${display(value, 4)}%`

const percentageCalculator = defineGeneratorTool(
  "percentage-calculator",
  (input) => {
    const mode = optionString(input, "mode", "of")

    if (mode === "change") {
      const from = numericOption(input, "from", "the starting value")
      const to = numericOption(input, "to", "the ending value")
      if (from === 0) return fail("The starting value cannot be zero.")
      const change = ((to - from) / Math.abs(from)) * 100
      const direction = change > 0 ? "increase" : change < 0 ? "decrease" : "no change"
      return [
        `From ${display(from)} to ${display(to)}: ${change > 0 ? "+" : ""}${percentText(change)} ${direction}`,
        "",
        `Formula: (${display(to)} − ${display(from)}) ÷ |${display(from)}| × 100`,
      ].join("\n")
    }

    const percent = numericOption(input, "percent", "the percent")
    const value = numericOption(input, "value", "the value")

    if (mode === "what") {
      if (value === 0) return fail("The whole cannot be zero.")
      const result = (percent / value) * 100
      return [
        `${display(percent)} is ${percentText(result)} of ${display(value)}`,
        "",
        `Formula: ${display(percent)} ÷ ${display(value)} × 100`,
      ].join("\n")
    }

    if (mode === "reverse") {
      if (percent === 0) return fail("The percent cannot be zero.")
      const whole = (value / percent) * 100
      return [
        `${display(value)} is ${percentText(percent)} of ${display(whole)}`,
        "",
        `Formula: ${display(value)} ÷ ${percentText(percent)} × 100`,
      ].join("\n")
    }

    const result = (percent / 100) * value
    return [
      `${percentText(percent)} of ${display(value)} = ${display(result)}`,
      "",
      `Formula: ${display(value)} × ${display(percent, 4)} ÷ 100`,
    ].join("\n")
  },
  "Calculated",
)

/* ------------------------------------------------------------ random */

const secureRandomInt = (maxExclusive: number): number => {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive <= 0) {
    return fail("The picker could not choose a random item.")
  }
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive
  const buffer = new Uint32Array(1)
  for (;;) {
    globalThis.crypto.getRandomValues(buffer)
    const value = buffer[0] ?? 0
    if (value < limit) return value % maxExclusive
  }
}

const randomPicker = defineGeneratorTool(
  "random-picker",
  (input) => {
    const text = optionString(input, "items", "")
    let items = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    if (items.length === 1 && (items[0] ?? "").includes(",")) {
      items = (items[0] ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    }
    if (items.length === 0) return fail("Add at least one item, one per line.")
    const count = Math.max(1, integerOption(input, "count", "The number of winners"))
    if (count > items.length) {
      return fail(`Pick at most ${items.length} winner${items.length === 1 ? "" : "s"}.`)
    }

    const shuffled = [...items]
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = secureRandomInt(index + 1)
      const current = shuffled[index] ?? ""
      shuffled[index] = shuffled[swapIndex] ?? ""
      shuffled[swapIndex] = current
    }

    const winners = shuffled.slice(0, count)
    const showOrder = optionBoolean(input, "showOrder", false) || count >= items.length
    return [
      count === 1 ? `Winner: ${winners[0] ?? ""}` : "Winners:",
      ...(count === 1 ? [] : winners.map((winner, index) => `${index + 1}. ${winner}`)),
      "",
      `${items.length} entered · ${count} picked with secure random values`,
      ...(showOrder
        ? ["", "Shuffled order:", ...shuffled.map((item, index) => `${index + 1}. ${item}`)]
        : []),
    ].join("\n")
  },
  "Picked",
)

/* ---------------------------------------------------------------- QR */

type QrMode = "text" | "url" | "wifi"

const isQrMode = (value: string): value is QrMode =>
  value === "text" || value === "url" || value === "wifi"

const escapeWifi = (value: string): string => value.replace(/([\\;,:"])/g, "\\$1")

const qrPayload = (input: Parameters<ToolModule["run"]>[0]): { payload: string; label: string } => {
  const mode = optionString(input, "mode", "url")
  if (!isQrMode(mode)) return fail("Choose text, URL, or Wi-Fi for the QR content.")
  if (mode === "text") {
    const text = optionString(input, "text", "").trim()
    if (text.length === 0) return fail("Enter the text to place in the QR code.")
    return { payload: text, label: "Text" }
  }
  if (mode === "url") {
    const url = optionString(input, "url", "").trim()
    if (url.length === 0) return fail("Enter a URL to place in the QR code.")
    return { payload: url, label: "URL" }
  }
  const ssid = optionString(input, "wifiSsid", "").trim()
  if (ssid.length === 0) return fail("Enter the Wi-Fi network name.")
  const password = optionString(input, "wifiPassword", "")
  const securityRaw = optionString(input, "wifiSecurity", "WPA")
  const security = securityRaw === "WEP" || securityRaw === "nopass" ? securityRaw : "WPA"
  const hidden = optionBoolean(input, "wifiHidden", false)
  const payload = `WIFI:T:${security};S:${escapeWifi(ssid)};P:${escapeWifi(password)};H:${hidden ? "true" : "false"};;`
  return { payload, label: "Wi-Fi" }
}

type ErrorLevel = "L" | "M" | "Q" | "H"

const errorLevel = (input: Parameters<ToolModule["run"]>[0]): ErrorLevel => {
  const value = optionString(input, "errorCorrection", "M").toUpperCase()
  return value === "L" || value === "Q" || value === "H" ? value : "M"
}

const qrGenerator = defineTool(
  "qr-generator",
  async (input) => {
    const { payload, label } = qrPayload(input)
    const size = Math.min(2048, Math.max(128, Math.round(optionNumber(input, "size", 512))))
    const level = errorLevel(input)
    const qrcode = await import("qrcode")
    const options = {
      errorCorrectionLevel: level,
      margin: 4,
      width: size,
      color: { dark: "#211D17ff", light: "#ffffffff" },
    } as const
    const svg = await qrcode.toString(payload, { ...options, type: "svg" })
    const dataUrl = await qrcode.toDataURL(payload, { ...options, type: "image/png" })
    const comma = dataUrl.indexOf(",")
    if (comma < 0) throw new Error("The QR image could not be encoded.")
    const png = Uint8Array.from(bytesFromBase64(dataUrl.slice(comma + 1))).buffer

    return {
      text: [
        `${label}: ${payload}`,
        "",
        "SVG",
        svg.trim(),
        "",
        `PNG: qr-code.png · ${size}×${size} px · error correction ${level}`,
      ].join("\n"),
      files: [
        new File([png], "qr-code.png", { type: "image/png" }),
        new File([svg], "qr-code.svg", { type: "image/svg+xml" }),
      ],
    }
  },
  "Stamped",
)

const decodeImage = async (
  file: File,
): Promise<{ text: string; width: number; height: number }> => {
  if (typeof document === "undefined") {
    throw new Error("The QR scanner needs a browser canvas.")
  }
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")

  let source: CanvasImageSource
  let width = 0
  let height = 0
  let release: (() => void) | undefined

  let bitmap: ImageBitmap | null = null
  if (typeof createImageBitmap === "function") {
    try {
      bitmap = await createImageBitmap(file)
    } catch {
      bitmap = null
    }
  }

  if (bitmap !== null) {
    source = bitmap
    width = bitmap.width
    height = bitmap.height
    release = () => bitmap?.close()
  } else {
    const url = URL.createObjectURL(file)
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image()
        element.addEventListener("load", () => resolve(element), { once: true })
        element.addEventListener(
          "error",
          () => reject(new Error("The image could not be opened.")),
          { once: true },
        )
        element.src = url
      })
      source = image
      width = image.naturalWidth
      height = image.naturalHeight
    } catch (cause) {
      URL.revokeObjectURL(url)
      throw cause
    }
    release = () => URL.revokeObjectURL(url)
  }

  try {
    if (width === 0 || height === 0) throw new Error("The image has no readable pixels.")
    const scale = Math.min(1, 2048 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const jsQR = (await import("jsqr")).default
    const result = jsQR(pixels.data, pixels.width, pixels.height, {
      inversionAttempts: "attemptBoth",
    })
    if (result === null) throw new Error("No QR code found in this image.")
    return { text: result.data, width: canvas.width, height: canvas.height }
  } finally {
    release?.()
  }
}

const qrScanner = defineTool(
  "qr-scanner",
  async (input) => {
    const file = input.files[0]
    const payload = optionString(input, "payload", "").trim()

    let source: File
    let sourceLabel: string
    if (file !== undefined) {
      source = file
      sourceLabel = file.name
    } else if (payload.length > 0) {
      const qrcode = await import("qrcode")
      const dataUrl = await qrcode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 4,
        width: 640,
        type: "image/png",
      })
      const comma = dataUrl.indexOf(",")
      if (comma < 0) throw new Error("The test QR image could not be encoded.")
      const png = Uint8Array.from(bytesFromBase64(dataUrl.slice(comma + 1))).buffer
      source = new File([png], "payload-test.png", {
        type: "image/png",
      })
      sourceLabel = "generated test code"
    } else {
      return fail("Stage a QR image, or enter a payload to generate a test code.")
    }

    try {
      const result = await decodeImage(source)
      return {
        text: [
          "Decoded text:",
          result.text,
          "",
          `Source: ${sourceLabel} · ${result.width}×${result.height} px`,
        ].join("\n"),
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The QR scan could not finish."
      return {
        text: [
          "No QR code found.",
          message === "No QR code found in this image."
            ? "Try a sharper, closer image with the code square to the frame."
            : message,
          "",
          `Source: ${sourceLabel}`,
          payload.length > 0 && file !== undefined
            ? "Tip: remove the image to run the payload as a generated test code."
            : "",
        ]
          .filter((line) => line.length > 0)
          .join("\n"),
      }
    }
  },
  "Read",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "unit-converter": unitConverter,
  "timezone-converter": timezoneConverter,
  "number-base-converter": numberBaseConverter,
  "roman-numeral-converter": romanNumeralConverter,
  "fuel-economy-converter": fuelEconomyConverter,
  "typography-converter": typographyConverter,
  "date-difference": dateDifference,
  "age-calculator": ageCalculator,
  "percentage-calculator": percentageCalculator,
  "random-picker": randomPicker,
  "qr-generator": qrGenerator,
  "qr-scanner": qrScanner,
}
