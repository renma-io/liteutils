/**
 * Field specs, builders and decoding.
 *
 * The model stores raw input (a string for typed controls, a boolean for
 * toggles, an array for lists) so a half-typed value such as `1.` survives.
 * `decodeValues` turns raw input into typed values immediately before compute.
 */

export interface VisibleWhen {
  readonly field: string
  readonly is: ReadonlyArray<string | boolean>
}

interface FieldBase<T> {
  readonly label: string
  readonly hint?: string
  readonly group?: string
  readonly advanced?: boolean
  readonly visibleWhen?: VisibleWhen
  readonly default: T
  /** Phantom value marker; never present at runtime, read by `ValuesOf`. */
  readonly "~value"?: T
}

export interface NumberField extends FieldBase<number> {
  readonly type: "number"
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly unit?: string
  readonly prefix?: string
  readonly control?: "input" | "slider"
}

export interface TextField extends FieldBase<string> {
  readonly type: "text"
  readonly placeholder?: string
  readonly multiline?: boolean
  readonly mono?: boolean
  readonly primary?: boolean
  readonly acceptFiles?: ReadonlyArray<string>
  readonly maxLength?: number
  /**
   * A password or other secret. It is masked in the UI and is always left out
   * of share links. A tool that must never persist its values should also set
   * `chain: false` (which hides recipes and stacking) and refuse multi-file
   * stacks.
   */
  readonly secret?: boolean
}

export interface ChoiceField<V extends string = string> extends FieldBase<V> {
  readonly type: "choice"
  readonly options: ReadonlyArray<{ readonly value: V; readonly label: string }>
  readonly control?: "auto" | "segmented" | "select" | "chips"
}

export interface ToggleField extends FieldBase<boolean> {
  readonly type: "toggle"
}

export interface ColorField extends FieldBase<string> {
  readonly type: "color"
  readonly alpha?: boolean
}

export interface DateField extends FieldBase<string> {
  readonly type: "date"
  readonly withTime?: boolean
}

export interface ListField<Item extends Fields = Fields>
  extends FieldBase<ReadonlyArray<ValuesOf<Item>>> {
  readonly type: "list"
  readonly item: Item
  readonly itemLabel: string
  readonly min?: number
  readonly max?: number
}

export type FieldSpec =
  | NumberField
  | TextField
  | ChoiceField
  | ToggleField
  | ColorField
  | DateField
  | ListField

export type Fields = Readonly<Record<string, FieldSpec>>

export type ValuesOf<F extends Fields> = {
  readonly [K in keyof F]: F[K] extends { readonly "~value"?: infer T } ? T : never
}

export interface FieldIssue {
  readonly field: string
  readonly message: string
}

/**
 * Builders infer each field's value type. `choice` infers the union of its
 * option values, and `list` infers an array of its item row type.
 */
export const F = {
  number: (
    label: string,
    def: number,
    opts?: Omit<NumberField, "type" | "label" | "default">,
  ): NumberField => ({ type: "number", label, default: def, ...opts }),

  text: (
    label: string,
    def = "",
    opts?: Omit<TextField, "type" | "label" | "default">,
  ): TextField => ({ type: "text", label, default: def, ...opts }),

  choice: <const V extends string>(
    label: string,
    def: NoInfer<V>,
    options: ReadonlyArray<readonly [value: V, label: string]>,
    opts?: Omit<ChoiceField<V>, "type" | "label" | "default" | "options">,
  ): ChoiceField<V> => ({
    type: "choice",
    label,
    default: def,
    options: options.map(([value, optionLabel]) => ({ value, label: optionLabel })),
    ...opts,
  }),

  toggle: (
    label: string,
    def = false,
    opts?: Omit<ToggleField, "type" | "label" | "default">,
  ): ToggleField => ({ type: "toggle", label, default: def, ...opts }),

  color: (
    label: string,
    def: string,
    opts?: Omit<ColorField, "type" | "label" | "default">,
  ): ColorField => ({ type: "color", label, default: def, ...opts }),

  date: (
    label: string,
    def = "today",
    opts?: Omit<DateField, "type" | "label" | "default">,
  ): DateField => ({ type: "date", label, default: def, ...opts }),

  list: <const Item extends Fields>(
    label: string,
    item: Item,
    def: ReadonlyArray<ValuesOf<Item>>,
    opts: Omit<ListField<Item>, "type" | "label" | "default" | "item">,
  ): ListField<Item> => ({ type: "list", label, item, default: def, ...opts }),
}

const parseNumber = (raw: unknown): number | undefined => {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined
  if (typeof raw !== "string") return undefined
  const text = raw.trim()
  if (text.length === 0) return undefined
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

const numberIssue = (field: NumberField, value: number): string | undefined => {
  if (field.min !== undefined && value < field.min) {
    return field.max !== undefined
      ? `Enter a number between ${field.min} and ${field.max}.`
      : `Enter a number of at least ${field.min}.`
  }
  if (field.max !== undefined && value > field.max) {
    return `Enter a number of at most ${field.max}.`
  }
  return undefined
}

const decodeToggle = (field: ToggleField, raw: unknown): boolean => {
  if (typeof raw === "boolean") return raw
  if (typeof raw === "string") {
    const value = raw.trim().toLowerCase()
    if (value === "true" || value === "on" || value === "1") return true
    if (value === "false" || value === "off" || value === "0") return false
  }
  return field.default
}

const NAMED_COLORS: ReadonlySet<string> = new Set(
  `
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue
  blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk
  crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki
  darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue
  dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite
  gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
  lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
  lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen
  magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
  mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
  powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown
  seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen
  steelblue tan teal thistle tomato transparent turquoise violet wheat white whitesmoke
  yellow yellowgreen currentcolor
  `
    .trim()
    .split(/\s+/u),
)

const NUMBER_TOKEN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu
const PERCENT_TOKEN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?%$/iu
const ANGLE_TOKEN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:deg|grad|rad|turn)?$/iu
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/u
const FUNCTIONAL_COLOR = /^([a-z]+)\(([^()]*)\)$/u
const COLOR_SPACE =
  /^(?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65|--[a-z0-9-]+)$/u

const isAlpha = (token: string): boolean =>
  token === "none" || NUMBER_TOKEN.test(token) || PERCENT_TOKEN.test(token)

const isColorComponent = (token: string): boolean =>
  token === "none" || NUMBER_TOKEN.test(token) || PERCENT_TOKEN.test(token)

const isHue = (token: string): boolean => token === "none" || ANGLE_TOKEN.test(token)

interface ColorArguments {
  readonly args: ReadonlyArray<string>
  readonly alpha?: string
}

const splitColorArguments = (inner: string): ColorArguments | undefined => {
  const slashParts = inner.split("/")
  if (slashParts.length > 2) return undefined
  const body = (slashParts[0] ?? "").trim()
  const alphaText = slashParts[1]
  const alpha = alphaText === undefined ? undefined : alphaText.trim()
  if (body.length === 0) return undefined
  if (alpha !== undefined && alpha.length === 0) return undefined
  if (body.includes(",")) {
    if (alpha !== undefined) return undefined
    return { args: body.split(",").map((part) => part.trim()) }
  }
  const args = body.split(/\s+/u).filter((part) => part.length > 0)
  return alpha === undefined ? { args } : { args, alpha }
}

const isFunctionalColor = (value: string): boolean => {
  const match = FUNCTIONAL_COLOR.exec(value)
  if (match === null) return false
  const name = match[1] ?? ""
  const parsed = splitColorArguments(match[2] ?? "")
  if (parsed === undefined) return false
  const args = [...parsed.args]
  let alpha = parsed.alpha

  if (name === "rgb" || name === "rgba") {
    if (args.length === 4) {
      if (alpha !== undefined) return false
      alpha = args.pop()
    }
    if (args.length !== 3) return false
    return (alpha === undefined || isAlpha(alpha)) && args.every(isColorComponent)
  }

  if (name === "hsl" || name === "hsla" || name === "hwb") {
    if (args.length === 4) {
      if (alpha !== undefined) return false
      alpha = args.pop()
    }
    if (args.length !== 3) return false
    const [hue, second, third] = args
    return (
      (alpha === undefined || isAlpha(alpha)) &&
      hue !== undefined &&
      isHue(hue) &&
      second !== undefined &&
      (second === "none" || PERCENT_TOKEN.test(second)) &&
      third !== undefined &&
      (third === "none" || PERCENT_TOKEN.test(third))
    )
  }

  if (name === "lab" || name === "oklab") {
    if (alpha !== undefined && !isAlpha(alpha)) return false
    return args.length === 3 && args.every(isColorComponent)
  }

  if (name === "lch" || name === "oklch") {
    if (alpha !== undefined && !isAlpha(alpha)) return false
    const [lightness, chroma, hue] = args
    return (
      args.length === 3 &&
      lightness !== undefined &&
      isColorComponent(lightness) &&
      chroma !== undefined &&
      isColorComponent(chroma) &&
      hue !== undefined &&
      isHue(hue)
    )
  }

  if (name === "color") {
    if (alpha !== undefined && !isAlpha(alpha)) return false
    const [space, ...components] = args
    return (
      space !== undefined &&
      COLOR_SPACE.test(space) &&
      components.length === 3 &&
      components.every(isColorComponent)
    )
  }

  if (name === "device-cmyk") {
    if (alpha !== undefined && !isAlpha(alpha)) return false
    return args.length === 4 && args.every(isColorComponent)
  }

  return false
}

const isCssColor = (value: string): boolean => {
  const candidate = value.trim().toLowerCase()
  if (candidate.length === 0) return false
  if (NAMED_COLORS.has(candidate)) return true
  if (HEX_COLOR.test(candidate)) return true
  return isFunctionalColor(candidate)
}

const isCalendarDate = (year: number, month: number, day: number): boolean => {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u
const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:Z|([+-])(\d{2}):?(\d{2}))?$/u

const isIsoDate = (value: string): boolean => {
  const dateMatch = ISO_DATE.exec(value)
  if (dateMatch !== null) {
    const [, year = "", month = "", day = ""] = dateMatch
    return isCalendarDate(Number(year), Number(month), Number(day))
  }
  const timeMatch = ISO_DATE_TIME.exec(value)
  if (timeMatch === null) return false
  const [
    ,
    year = "",
    month = "",
    day = "",
    hours = "",
    minutes = "",
    seconds = "",
    ,
    ,
    offsetHours = "",
    offsetMinutes = "",
  ] = timeMatch
  if (!isCalendarDate(Number(year), Number(month), Number(day))) return false
  if (Number(hours) > 23 || Number(minutes) > 59) return false
  if (seconds.length > 0 && Number(seconds) > 59) return false
  if (offsetHours.length > 0 && (Number(offsetHours) > 23 || Number(offsetMinutes) > 59)) {
    return false
  }
  return true
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const decodeList = (
  key: string,
  field: ListField,
  raw: unknown,
  issues: Array<FieldIssue>,
): unknown => {
  if (raw === undefined || raw === null) return field.default
  if (!Array.isArray(raw)) {
    issues.push({ field: key, message: "Enter a list of rows." })
    return field.default
  }
  const rows: Array<ValuesOf<Fields>> = []
  for (const [index, row] of raw.entries()) {
    if (!isRecord(row)) {
      issues.push({ field: `${key}[${index}]`, message: "This row is not valid." })
      continue
    }
    const decoded = decodeValues(field.item, row)
    for (const issue of decoded.issues) {
      issues.push({ field: `${key}[${index}].${issue.field}`, message: issue.message })
    }
    rows.push(decoded.values)
  }
  return rows
}

const decodeField = (
  key: string,
  field: FieldSpec,
  raw: unknown,
  issues: Array<FieldIssue>,
): unknown => {
  switch (field.type) {
    case "number": {
      if (raw === undefined || raw === null) return field.default
      const value = parseNumber(raw)
      if (value === undefined) {
        issues.push({ field: key, message: "Enter a number." })
        return field.default
      }
      const issue = numberIssue(field, value)
      if (issue !== undefined) issues.push({ field: key, message: issue })
      return value
    }
    case "text":
      if (typeof raw === "string") return raw
      if (raw === undefined || raw === null) return field.default
      if (typeof raw === "number" || typeof raw === "boolean") return String(raw)
      return field.default
    case "choice":
      if (raw === undefined || raw === null) return field.default
      if (typeof raw === "string" && field.options.some((option) => option.value === raw)) {
        return raw
      }
      issues.push({ field: key, message: "Choose one of the listed options." })
      return field.default
    case "toggle":
      return decodeToggle(field, raw)
    case "color":
      if (raw === undefined || raw === null) return field.default
      if (typeof raw === "string" && isCssColor(raw)) return raw.trim()
      issues.push({ field: key, message: "Enter a valid CSS color." })
      return field.default
    case "date":
      if (raw === undefined || raw === null) return field.default
      if (typeof raw === "string") {
        const value = raw.trim()
        if (value === "today" || isIsoDate(value)) return value
      }
      issues.push({
        field: key,
        message: field.withTime === true ? "Enter a date and time." : "Enter a date as YYYY-MM-DD.",
      })
      return field.default
    case "list":
      return decodeList(key, field, raw, issues)
    default: {
      const exhaustive: never = field
      return exhaustive
    }
  }
}

/**
 * Decode raw model values against `fields`. Every field gets a value, so the
 * returned object always has the `ValuesOf<F>` shape; a value with an issue is
 * a safe fallback and callers must not run compute while `issues` is non-empty.
 */
export const decodeValues = <F extends Fields>(
  fields: F,
  raw: Readonly<Record<string, unknown>>,
): { readonly values: ValuesOf<F>; readonly issues: ReadonlyArray<FieldIssue> } => {
  const values: Record<string, unknown> = {}
  const issues: Array<FieldIssue> = []
  for (const [key, field] of Object.entries(fields)) {
    const input = Object.hasOwn(raw, key) ? raw[key] : undefined
    values[key] = decodeField(key, field, input, issues)
  }
  return { values: values as ValuesOf<F>, issues }
}
