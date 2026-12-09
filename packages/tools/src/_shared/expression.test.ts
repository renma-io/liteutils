import { describe, expect, it } from "vitest"
import { evaluate } from "./expression.ts"

describe("expression parser", () => {
  it("follows the usual precedence and associativity", () => {
    expect(evaluate("2 + 3 * 4")).toBe(14)
    expect(evaluate("(2 + 3) * 4")).toBe(20)
    expect(evaluate("2^3^2")).toBe(512)
    expect(evaluate("-2^2")).toBe(-4)
    expect(evaluate("(-2)^2")).toBe(4)
    expect(evaluate("2^-3")).toBe(0.125)
    expect(evaluate("2!^3")).toBe(8)
    expect(evaluate("2^3!")).toBe(64)
    expect(evaluate("10 % 3")).toBe(1)
    expect(evaluate("6 × 7 ÷ 2")).toBe(21)
    expect(evaluate("−3 + 5")).toBe(2)
    expect(evaluate("1e3")).toBe(1000)
  })

  it("reads constants", () => {
    expect(evaluate("pi")).toBeCloseTo(Math.PI, 12)
    expect(evaluate("e")).toBeCloseTo(Math.E, 12)
    expect(evaluate("tau")).toBeCloseTo(Math.PI * 2, 12)
    expect(evaluate("phi")).toBeCloseTo((1 + Math.sqrt(5)) / 2, 12)
    expect(evaluate("π")).toBeCloseTo(Math.PI, 12)
  })

  it("evaluates the supported functions", () => {
    expect(evaluate("sqrt(16)")).toBe(4)
    expect(evaluate("cbrt(-8)")).toBe(-2)
    expect(evaluate("abs(-2)")).toBe(2)
    expect(evaluate("ln(e)")).toBeCloseTo(1, 12)
    expect(evaluate("log(1000)")).toBe(3)
    expect(evaluate("log2(1024)")).toBe(10)
    expect(evaluate("log10(1000)")).toBe(3)
    expect(evaluate("exp(0)")).toBe(1)
    expect(evaluate("floor(-1.2)")).toBe(-2)
    expect(evaluate("ceil(-1.2)")).toBe(-1)
    expect(evaluate("round(2.567, 2)")).toBe(2.57)
    expect(evaluate("sign(-5)")).toBe(-1)
    expect(evaluate("hypot(3, 4)")).toBe(5)
    expect(evaluate("root(3, -8)")).toBe(-2)
    expect(evaluate("logb(3, 81)")).toBeCloseTo(4, 12)
    expect(evaluate("min(3, 1, 2)")).toBe(1)
    expect(evaluate("max(3, 1, 2)")).toBe(3)
    expect(evaluate("gcd(12, 18)")).toBe(6)
    expect(evaluate("lcm(12, 18)")).toBe(36)
    expect(evaluate("ncr(5, 2)")).toBe(10)
    expect(evaluate("npr(5, 2)")).toBe(20)
    expect(evaluate("fact(5)")).toBe(120)
  })

  it("applies the angle mode to trigonometry", () => {
    expect(evaluate("sin(90)")).toBe(1)
    expect(evaluate("cos(0)")).toBe(1)
    expect(evaluate("tan(45)")).toBeCloseTo(1, 12)
    expect(evaluate("asin(1)")).toBe(90)
    expect(evaluate("acos(0)")).toBe(90)
    expect(evaluate("atan(1)")).toBe(45)
    expect(evaluate("sin(pi / 2)", { angle: "rad" })).toBe(1)
    expect(evaluate("asin(1)", { angle: "rad" })).toBeCloseTo(Math.PI / 2, 12)
    expect(evaluate("cosh(0)")).toBe(1)
    expect(evaluate("sinh(0)")).toBe(0)
    expect(evaluate("tanh(0)")).toBe(0)
    expect(evaluate("acosh(1)")).toBe(0)
    expect(evaluate("atanh(0)")).toBe(0)
  })

  it("evaluates named variables when they are provided", () => {
    expect(evaluate("x^2 + y", { variables: { x: 3, y: 4 } })).toBe(13)
    expect(evaluate("x", { variables: { x: 2.5 } })).toBe(2.5)
    expect(() => evaluate("z", { variables: { x: 1 } })).toThrow(/Unknown name/u)
  })

  it("returns clear errors instead of NaN or Infinity", () => {
    for (const [expression, message] of [
      ["", /Enter an expression/u],
      ["1 / 0", /Division by zero/u],
      ["1 % 0", /zero divisor/u],
      ["sqrt(-1)", /sqrt needs/u],
      ["ln(0)", /greater than zero/u],
      ["log(-1)", /greater than zero/u],
      ["asin(2)", /between −1 and 1/u],
      ["tan(90)", /undefined/u],
      ["0^0", /undefined/u],
      ["0^-1", /negative power/u],
      ["(-8)^0.5", /whole-number exponent/u],
      ["10^1000", /too large/u],
      ["(-1)!", /whole number of zero or more/u],
      ["171!", /limited to 170/u],
      ["foo", /Unknown name/u],
      ["foo(1)", /Unknown function/u],
      ["2(3)", /unexpected extra/u],
      ["(2 + 3", /closing parenthesis/u],
      ["sin()", /needs 1 argument/u],
      ["sin(1, 2)", /needs 1 argument/u],
      ["2 ** 3", /missing a value/u],
      ["ncr(1001, 2)", /too large/u],
      ["1e400", /not a finite number/u],
      ["min(1,2,3,4,5,6,7,8,9,10,11)", /Too many function arguments/u],
    ] as const) {
      expect(() => evaluate(expression), expression).toThrow(message)
    }
  })

  it("caps expression length and nesting depth", () => {
    expect(() => evaluate("1".repeat(501))).toThrow(/under 500 characters/u)
    expect(() => evaluate(`${"(".repeat(70)}1${")".repeat(70)}`)).toThrow(/nested too deeply/u)
  })
})
