/**
 * A small recursive-descent expression parser for the scientific calculators.
 *
 * Grammar:
 *
 *   expression   := additive
 *   additive     := multiplicative (('+' | '-') multiplicative)*
 *   multiplicative := unary (('*' | '/' | '%') unary)*
 *   unary        := ('+' | '-') unary | power
 *   power        := postfix ('^' unary)?          // right associative
 *   postfix      := primary ('!')*
 *   primary      := number | constant | variable
 *                 | function '(' expression (',' expression)* ')'
 *                 | '(' expression ')'
 *
 * There is no implicit multiplication, no `eval` and no `new Function`. Input
 * length, nesting depth and argument counts are capped so a pasted expression
 * cannot make the page work forever.
 */

export type AngleMode = "deg" | "rad"

export interface EvaluateOptions {
  readonly angle?: AngleMode
  readonly variables?: Readonly<Record<string, number>>
}

const MAX_LENGTH = 500
const MAX_TOKENS = 500
const MAX_DEPTH = 64
const MAX_ARGS = 10
const MAX_FACTORIAL = 170
const MAX_INTEGER = 1e12

type Token =
  | { readonly type: "number"; readonly value: number }
  | { readonly type: "name"; readonly value: string }
  | { readonly type: "operator"; readonly value: string }
  | { readonly type: "lparen" }
  | { readonly type: "rparen" }
  | { readonly type: "comma" }
  | { readonly type: "eof" }

const fail = (message: string): never => {
  throw new Error(message)
}

const finite = (value: number): number => {
  if (!Number.isFinite(value)) throw new Error("The result is not a finite number.")
  return value
}

const normalize = (raw: string): string =>
  raw
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .replaceAll("–", "-")
    .replaceAll("π", "pi")

const tokenize = (source: string): ReadonlyArray<Token> => {
  const tokens: Array<Token> = []
  let index = 0
  while (index < source.length) {
    const character = source.charAt(index)
    if (/\s/u.test(character)) {
      index += 1
      continue
    }
    const rest = source.slice(index)
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/u.exec(rest)
    if (number !== null) {
      const value = Number(number[0])
      if (!Number.isFinite(value)) throw new Error(`"${number[0]}" is not a finite number.`)
      tokens.push({ type: "number", value })
      index += number[0].length
    } else {
      const name = /^[A-Za-z_][A-Za-z0-9_]*/u.exec(rest)
      if (name !== null) {
        tokens.push({ type: "name", value: name[0].toLowerCase() })
        index += name[0].length
      } else if ("+-*/^%!".includes(character)) {
        tokens.push({ type: "operator", value: character })
        index += 1
      } else if (character === "(") {
        tokens.push({ type: "lparen" })
        index += 1
      } else if (character === ")") {
        tokens.push({ type: "rparen" })
        index += 1
      } else if (character === ",") {
        tokens.push({ type: "comma" })
        index += 1
      } else {
        throw new Error(`Unsupported character "${character}".`)
      }
    }
    if (tokens.length > MAX_TOKENS) throw new Error("The expression has too many parts.")
  }
  tokens.push({ type: "eof" })
  return tokens
}

const factorial = (value: number): number => {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error("Factorial needs a whole number of zero or more.")
  }
  if (value > MAX_FACTORIAL) {
    throw new Error(`Factorial is limited to ${MAX_FACTORIAL} in this calculator.`)
  }
  let result = 1
  for (let factor = 2; factor <= value; factor += 1) result *= factor
  return finite(result)
}

const integer = (value: number, label: string): number => {
  if (!Number.isInteger(value)) throw new Error(`${label} must be a whole number.`)
  if (Math.abs(value) > MAX_INTEGER) throw new Error(`${label} is too large.`)
  return value
}

const gcd = (left: number, right: number): number => {
  let a = Math.abs(integer(left, "GCD arguments"))
  let b = Math.abs(integer(right, "GCD arguments"))
  while (b !== 0) {
    const next = a % b
    a = b
    b = next
  }
  return a
}

const lcm = (left: number, right: number): number => {
  const a = Math.abs(integer(left, "LCM arguments"))
  const b = Math.abs(integer(right, "LCM arguments"))
  if (a === 0 || b === 0) return 0
  return finite((a / gcd(a, b)) * b)
}

const combinations = (n: number, r: number, ordered: boolean): number => {
  const total = integer(n, "n")
  const chosen = integer(r, "r")
  if (total < 0 || chosen < 0) throw new Error("n and r must be zero or more.")
  if (total > 1000) throw new Error("n is too large for this calculator.")
  if (chosen > total) throw new Error("r cannot be larger than n.")
  const count = ordered ? chosen : Math.min(chosen, total - chosen)
  let result = 1
  for (let step = 1; step <= count; step += 1) {
    result = ordered ? result * (total - step + 1) : (result * (total - step + 1)) / step
    if (!Number.isFinite(result)) throw new Error("That combination is too large.")
  }
  return Math.round(result)
}

const root = (degree: number, value: number): number => {
  const whole = integer(degree, "The root degree")
  if (whole < 2 || whole > 100) throw new Error("The root degree must be from 2 to 100.")
  if (value < 0 && whole % 2 === 0) {
    throw new Error("An even root of a negative number is not real.")
  }
  const magnitude = Math.abs(value) ** (1 / whole)
  return value < 0 ? -magnitude : magnitude
}

type FunctionSpec = {
  readonly min: number
  readonly max: number
  readonly run: (args: ReadonlyArray<number>, angle: AngleMode) => number
}

const toRadians = (value: number, angle: AngleMode): number =>
  angle === "deg" ? (value * Math.PI) / 180 : value

const fromRadians = (value: number, angle: AngleMode): number =>
  angle === "deg" ? (value * 180) / Math.PI : value

const trig = (name: string, value: number, angle: AngleMode): number => {
  const radians = toRadians(value, angle)
  switch (name) {
    case "sin":
      return Math.sin(radians)
    case "cos":
      return Math.cos(radians)
    case "tan": {
      if (Math.abs(Math.cos(radians)) < 1e-12)
        throw new Error("Tangent is undefined at that angle.")
      return Math.tan(radians)
    }
    case "asin":
      if (Math.abs(value) > 1) throw new Error("asin needs a value between −1 and 1.")
      return fromRadians(Math.asin(value), angle)
    case "acos":
      if (Math.abs(value) > 1) throw new Error("acos needs a value between −1 and 1.")
      return fromRadians(Math.acos(value), angle)
    case "atan":
      return fromRadians(Math.atan(value), angle)
    default:
      return fail(`Unknown trigonometric function "${name}".`)
  }
}

const FUNCTIONS: Readonly<Record<string, FunctionSpec>> = {
  abs: { min: 1, max: 1, run: ([value]) => Math.abs(value ?? 0) },
  acos: { min: 1, max: 1, run: ([value], angle) => trig("acos", value ?? 0, angle) },
  acosh: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) < 1) throw new Error("acosh needs a value of 1 or more.")
      return Math.acosh(value ?? 0)
    },
  },
  asin: { min: 1, max: 1, run: ([value], angle) => trig("asin", value ?? 0, angle) },
  asinh: { min: 1, max: 1, run: ([value]) => Math.asinh(value ?? 0) },
  atan: { min: 1, max: 1, run: ([value], angle) => trig("atan", value ?? 0, angle) },
  atanh: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if (Math.abs(value ?? 0) >= 1) throw new Error("atanh needs a value between −1 and 1.")
      return Math.atanh(value ?? 0)
    },
  },
  cbrt: { min: 1, max: 1, run: ([value]) => Math.cbrt(value ?? 0) },
  ceil: { min: 1, max: 1, run: ([value]) => Math.ceil(value ?? 0) },
  cos: { min: 1, max: 1, run: ([value], angle) => trig("cos", value ?? 0, angle) },
  cosh: { min: 1, max: 1, run: ([value]) => Math.cosh(value ?? 0) },
  exp: {
    min: 1,
    max: 1,
    run: ([value]) => {
      const result = Math.exp(value ?? 0)
      if (!Number.isFinite(result)) throw new Error("exp overflowed.")
      return result
    },
  },
  fact: { min: 1, max: 1, run: ([value]) => factorial(value ?? 0) },
  floor: { min: 1, max: 1, run: ([value]) => Math.floor(value ?? 0) },
  gcd: { min: 2, max: 2, run: ([left, right]) => gcd(left ?? 0, right ?? 0) },
  hypot: {
    min: 1,
    max: MAX_ARGS,
    run: (args) => Math.hypot(...args),
  },
  lcm: { min: 2, max: 2, run: ([left, right]) => lcm(left ?? 0, right ?? 0) },
  ln: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) <= 0) throw new Error("ln needs a value greater than zero.")
      return Math.log(value ?? 0)
    },
  },
  log: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) <= 0) throw new Error("log needs a value greater than zero.")
      return Math.log10(value ?? 0)
    },
  },
  log10: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) <= 0) throw new Error("log10 needs a value greater than zero.")
      return Math.log10(value ?? 0)
    },
  },
  log2: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) <= 0) throw new Error("log2 needs a value greater than zero.")
      return Math.log2(value ?? 0)
    },
  },
  logb: {
    min: 2,
    max: 2,
    run: ([base, value]) => {
      const b = base ?? 0
      const v = value ?? 0
      if (b <= 0 || b === 1) throw new Error("The logarithm base must be positive and not 1.")
      if (v <= 0) throw new Error("logb needs a value greater than zero.")
      return Math.log(v) / Math.log(b)
    },
  },
  max: { min: 1, max: MAX_ARGS, run: (args) => Math.max(...args) },
  min: { min: 1, max: MAX_ARGS, run: (args) => Math.min(...args) },
  ncr: { min: 2, max: 2, run: ([n, r]) => combinations(n ?? 0, r ?? 0, false) },
  npr: { min: 2, max: 2, run: ([n, r]) => combinations(n ?? 0, r ?? 0, true) },
  pow: { min: 2, max: 2, run: ([base, exponent]) => power(base ?? 0, exponent ?? 0) },
  root: { min: 2, max: 2, run: ([degree, value]) => root(degree ?? 0, value ?? 0) },
  round: {
    min: 1,
    max: 2,
    run: ([value, places]) => {
      const digits = places === undefined ? 0 : integer(places, "Round places")
      if (digits < 0 || digits > 12) throw new Error("Round places must be from 0 to 12.")
      const factor = 10 ** digits
      return Math.round((value ?? 0) * factor) / factor
    },
  },
  sign: { min: 1, max: 1, run: ([value]) => Math.sign(value ?? 0) },
  sin: { min: 1, max: 1, run: ([value], angle) => trig("sin", value ?? 0, angle) },
  sinh: { min: 1, max: 1, run: ([value]) => Math.sinh(value ?? 0) },
  sqrt: {
    min: 1,
    max: 1,
    run: ([value]) => {
      if ((value ?? 0) < 0) throw new Error("sqrt needs a value of zero or more.")
      return Math.sqrt(value ?? 0)
    },
  },
  tan: { min: 1, max: 1, run: ([value], angle) => trig("tan", value ?? 0, angle) },
  tanh: { min: 1, max: 1, run: ([value]) => Math.tanh(value ?? 0) },
}

const power = (base: number, exponent: number): number => {
  if (base === 0 && exponent === 0) throw new Error("0 to the power 0 is undefined.")
  if (base === 0 && exponent < 0) throw new Error("Zero cannot be raised to a negative power.")
  if (base < 0 && !Number.isInteger(exponent)) {
    throw new Error("A negative base needs a whole-number exponent.")
  }
  const result = base ** exponent
  if (!Number.isFinite(result)) throw new Error("That power is too large to show.")
  return result
}

class Parser {
  private index = 0
  private depth = 0
  private readonly tokens: ReadonlyArray<Token>
  private readonly angle: AngleMode
  private readonly variables: Readonly<Record<string, number>>

  constructor(tokens: ReadonlyArray<Token>, options: EvaluateOptions) {
    this.tokens = tokens
    this.angle = options.angle ?? "deg"
    this.variables = options.variables ?? {}
  }

  parse(): number {
    const value = this.additive()
    if (this.peek().type !== "eof") throw new Error("The expression has an unexpected extra part.")
    return finite(value)
  }

  private peek(): Token {
    return this.tokens[this.index] ?? { type: "eof" }
  }

  private next(): Token {
    const token = this.peek()
    this.index += 1
    return token
  }

  private isOperator(value: string): boolean {
    const token = this.peek()
    return token.type === "operator" && token.value === value
  }

  private enter(): void {
    this.depth += 1
    if (this.depth > MAX_DEPTH) throw new Error("The expression is nested too deeply.")
  }

  private leave(): void {
    this.depth -= 1
  }

  private additive(): number {
    let value = this.multiplicative()
    while (this.isOperator("+") || this.isOperator("-")) {
      const operator = this.next()
      const right = this.multiplicative()
      value = operator.type === "operator" && operator.value === "+" ? value + right : value - right
    }
    return value
  }

  private multiplicative(): number {
    let value = this.unary()
    while (this.isOperator("*") || this.isOperator("/") || this.isOperator("%")) {
      const operator = this.next()
      const right = this.unary()
      if (operator.type !== "operator") return value
      if (operator.value === "*") value *= right
      else if (operator.value === "/") {
        if (right === 0) throw new Error("Division by zero is not defined.")
        value /= right
      } else {
        if (right === 0) throw new Error("A remainder with a zero divisor is not defined.")
        value %= right
      }
    }
    return value
  }

  private unary(): number {
    if (this.isOperator("+")) {
      this.next()
      return this.unary()
    }
    if (this.isOperator("-")) {
      this.next()
      return -this.unary()
    }
    return this.power()
  }

  private power(): number {
    const base = this.postfix()
    if (!this.isOperator("^")) return base
    this.next()
    const exponent = this.unary()
    return power(base, exponent)
  }

  private postfix(): number {
    let value = this.primary()
    while (this.isOperator("!")) {
      this.next()
      value = factorial(value)
    }
    return value
  }

  private primary(): number {
    const token = this.next()
    switch (token.type) {
      case "number":
        return token.value
      case "lparen": {
        this.enter()
        const value = this.additive()
        if (this.next().type !== "rparen") throw new Error("A closing parenthesis is missing.")
        this.leave()
        return value
      }
      case "name": {
        if (this.peek().type === "lparen") {
          return this.call(token.value)
        }
        if (token.value === "pi") return Math.PI
        if (token.value === "e") return Math.E
        if (token.value === "tau") return Math.PI * 2
        if (token.value === "phi") return (1 + Math.sqrt(5)) / 2
        const variable = this.variables[token.value]
        if (variable !== undefined && Number.isFinite(variable)) return variable
        throw new Error(`Unknown name "${token.value}".`)
      }
      default:
        return fail("The expression is missing a value.")
    }
  }

  private call(name: string): number {
    const spec = FUNCTIONS[name]
    if (spec === undefined) throw new Error(`Unknown function "${name}".`)
    this.next()
    this.enter()
    const args: Array<number> = []
    if (this.peek().type === "rparen") {
      this.next()
    } else {
      for (;;) {
        if (args.length >= MAX_ARGS) throw new Error("Too many function arguments.")
        args.push(this.additive())
        const separator = this.next()
        if (separator.type === "rparen") break
        if (separator.type !== "comma") throw new Error("A closing parenthesis is missing.")
      }
    }
    this.leave()
    if (args.length < spec.min || args.length > spec.max) {
      const expected = spec.min === spec.max ? `${spec.min}` : `${spec.min} to ${spec.max}`
      throw new Error(
        `${name} needs ${expected} argument${spec.min === 1 && spec.max === 1 ? "" : "s"}.`,
      )
    }
    return finite(spec.run(args, this.angle))
  }
}

export const evaluate = (raw: string, options: EvaluateOptions = {}): number => {
  const source = normalize(raw).trim()
  if (source.length === 0) throw new Error("Enter an expression.")
  if (source.length > MAX_LENGTH)
    throw new Error(`Keep the expression under ${MAX_LENGTH} characters.`)
  const parser = new Parser(tokenize(source), options)
  return parser.parse()
}

export const SUPPORTED_FUNCTIONS = Object.keys(FUNCTIONS).sort()
