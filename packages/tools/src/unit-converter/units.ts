/**
 * Unit definitions and conversion helpers shared by the Unit Converter meta
 * and its compute function. Factors are the exact legacy values so converted
 * amounts keep the same digits after the port.
 */

export interface UnitDefinition {
  readonly label: string
  readonly symbol: string
  readonly factor: number
}

export type UnitGroup = Readonly<Record<string, UnitDefinition>>

const units = (definitions: ReadonlyArray<readonly [string, string, string, number]>): UnitGroup =>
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

const TEMPERATURE_UNITS: UnitGroup = {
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

export const UNIT_CATEGORIES = [
  "length",
  "mass",
  "temperature",
  "area",
  "volume",
  "speed",
  "pressure",
  "energy",
  "power",
  "data",
] as const

export type UnitCategory = (typeof UNIT_CATEGORIES)[number]

export const UNIT_GROUPS: Readonly<Record<UnitCategory, UnitGroup>> = {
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

const CATEGORY_LABELS: Readonly<Record<UnitCategory, string>> = {
  length: "Length",
  mass: "Mass",
  temperature: "Temperature",
  area: "Area",
  volume: "Volume",
  speed: "Speed",
  pressure: "Pressure",
  energy: "Energy",
  power: "Power",
  data: "Data",
}

export const UNIT_CATEGORY_OPTIONS: ReadonlyArray<readonly [UnitCategory, string]> =
  UNIT_CATEGORIES.map((category) => [category, CATEGORY_LABELS[category]] as const)

export const UNIT_OPTIONS: ReadonlyArray<readonly [string, string]> = UNIT_CATEGORIES.flatMap(
  (category) =>
    Object.entries(UNIT_GROUPS[category]).map(
      ([key, unit]) => [key, `${unit.label} (${unit.symbol})`] as const,
    ),
)

export const trimZeros = (value: string): string =>
  value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value

/** Compact display without exponent noise for ordinary conversions. */
export const display = (value: number, digits = 6): string => {
  if (!Number.isFinite(value)) return String(value)
  const safe = Object.is(value, -0) ? 0 : value
  if (safe !== 0 && (Math.abs(safe) >= 1e12 || Math.abs(safe) < 1e-7)) {
    return trimZeros(safe.toExponential(6))
  }
  return trimZeros(safe.toFixed(digits))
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

export const convertUnit = (
  category: UnitCategory,
  value: number,
  fromKey: string,
  toKey: string,
): number => {
  const group = UNIT_GROUPS[category]
  const from = group[fromKey]
  const to = group[toKey]
  if (from === undefined || to === undefined) {
    throw new Error("The from and to units must belong to the selected category.")
  }
  return category === "temperature"
    ? fromCelsius(toCelsius(value, fromKey), toKey)
    : (value * from.factor) / to.factor
}

/** Every unit in the category for the same value, in the legacy order. */
export const conversionRows = (
  category: UnitCategory,
  value: number,
  fromKey: string,
): ReadonlyArray<{ readonly label: string; readonly amount: number; readonly symbol: string }> => {
  const group = UNIT_GROUPS[category]
  const from = group[fromKey]
  if (from === undefined) {
    throw new Error("The from and to units must belong to the selected category.")
  }
  return Object.entries(group).map(([key, unit]) => ({
    label: unit.label,
    amount:
      category === "temperature"
        ? fromCelsius(toCelsius(value, fromKey), key)
        : (value * from.factor) / unit.factor,
    symbol: unit.symbol,
  }))
}
