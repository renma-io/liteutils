/**
 * The frozen v1 transform operations and the presets that replace them
 * (CONTRACTS §11.5 rule 5). A mapping is used only when the target preset is
 * ported; until Phase 4.5 the step keeps running through the frozen
 * `applyTransform` copy in apps/web.
 */
export interface LegacyTransformTarget {
  readonly tool: string
  readonly values: (options: Readonly<Record<string, unknown>>) => Record<string, unknown>
}

const text = (options: Readonly<Record<string, unknown>>, key: string): string => {
  const value = options[key]
  return typeof value === "string" ? value : ""
}

export const LEGACY_TRANSFORM_TARGETS: Readonly<Record<string, LegacyTransformTarget>> = {
  trim: {
    tool: "text-cleaner",
    values: () => ({ operation: "trim" }),
  },
  uppercase: {
    tool: "case-converter",
    values: () => ({ mode: "upper" }),
  },
  lowercase: {
    tool: "case-converter",
    values: () => ({ mode: "lower" }),
  },
  "collapse-spaces": {
    tool: "text-cleaner",
    values: () => ({ operation: "collapse-spaces" }),
  },
  "remove-blank-lines": {
    tool: "text-cleaner",
    values: () => ({ operation: "remove-blank-lines" }),
  },
  "dedupe-lines": {
    tool: "remove-duplicate-lines",
    values: () => ({}),
  },
  "sort-lines": {
    tool: "sort-lines",
    values: () => ({}),
  },
  replace: {
    tool: "find-replace",
    values: (options) => ({
      find: text(options, "find"),
      replace: text(options, "replace"),
    }),
  },
}

export const legacyTransformTarget = (operation: string): LegacyTransformTarget | undefined =>
  LEGACY_TRANSFORM_TARGETS[operation]
