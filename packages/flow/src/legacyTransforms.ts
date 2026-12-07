/**
 * The frozen v1 transform operations and the presets that replace them
 * (CONTRACTS §11.5 rule 5). Every current operation has a ported target since
 * Phase 4.5, and normalization retargets it to that preset; there is no
 * execution fallback. A step whose operation has no mapping stays as the
 * transitional `legacy-transform` shape and the planner reports it.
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

/**
 * Legacy tool slugs that a recipe step may follow to a new implementation
 * while the old page stays live. Empty since Phase 7.2 ported every frozen
 * workspace; saved steps now normalize to their own preset. Phase 9 removes
 * the transitional lookup with the rest of the legacy path.
 */
export const LEGACY_RECIPE_TOOL_TARGETS: Readonly<Record<string, string>> = {}
