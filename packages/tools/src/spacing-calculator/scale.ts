export interface SpacingStep {
  readonly token: string
  readonly pixels: number
  readonly rem: number
}

export const spacingScale = (
  base: number,
  ratio: number,
  steps: number,
  root: number,
): ReadonlyArray<SpacingStep> => {
  const safeBase = Math.max(0.01, base)
  const safeRatio = Math.max(1, ratio)
  const count = Math.max(1, Math.round(steps))
  const safeRoot = Math.max(1, root)
  return Array.from({ length: count }, (_, index) => {
    const pixels = safeBase * safeRatio ** index
    return {
      token: `--space-${index + 1}`,
      pixels: Math.round(pixels * 100) / 100,
      rem: Math.round((pixels / safeRoot) * 10_000) / 10_000,
    }
  })
}

export const spacingCss = (steps: ReadonlyArray<SpacingStep>): string =>
  [":root {", ...steps.map((step) => `  ${step.token}: ${step.rem}rem;`), "}"].join("\n")
