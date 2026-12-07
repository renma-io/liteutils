/**
 * Strict Semantic Versioning 2.0.0 parsing, precedence and bumps.
 *
 * A single leading `v` is accepted for convenience and removed from the
 * normalized version; everything after it must follow the specification.
 * Numeric identifiers use BigInt so very large versions compare without losing
 * precision. Build metadata is parsed but ignored by precedence, as the spec
 * requires.
 */

export interface SemVer {
  /** Normalized version without a leading v, e.g. `1.4.2-beta.1+build.42`. */
  readonly version: string
  readonly major: bigint
  readonly minor: bigint
  readonly patch: bigint
  readonly prerelease: ReadonlyArray<string>
  readonly build: ReadonlyArray<string>
  /** True when the input carried exactly one leading `v` or `V`. */
  readonly hadPrefix: boolean
}

export const RELEASE_TYPES = [
  "major",
  "minor",
  "patch",
  "premajor",
  "preminor",
  "prepatch",
  "prerelease",
  "release",
] as const

export type ReleaseType = (typeof RELEASE_TYPES)[number]

export const RELEASE_LABELS: Readonly<Record<ReleaseType, string>> = {
  major: "Major",
  minor: "Minor",
  patch: "Patch",
  premajor: "Pre-major",
  preminor: "Pre-minor",
  prepatch: "Pre-patch",
  prerelease: "Prerelease",
  release: "Release (drop prerelease)",
}

const NUMERIC_CORE = /^(0|[1-9]\d*)$/u
const NUMERIC_IDENTIFIER = /^\d+$/u
const IDENTIFIER = /^[0-9A-Za-z-]+$/u
const PRE_RELEASE_ID = /^(?:0|[1-9]\d*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)$/u

const fail = (message: string): never => {
  throw new Error(message)
}

const formatVersion = (
  major: bigint,
  minor: bigint,
  patch: bigint,
  prerelease: ReadonlyArray<string>,
  build: ReadonlyArray<string>,
): string => {
  const core = `${major}.${minor}.${patch}`
  const pre = prerelease.length === 0 ? "" : `-${prerelease.join(".")}`
  const meta = build.length === 0 ? "" : `+${build.join(".")}`
  return `${core}${pre}${meta}`
}

export const parseSemVer = (input: string): SemVer => {
  let text = input.trim()
  if (text.length === 0) fail("Enter a semantic version such as 1.2.3.")
  const hadPrefix = /^[vV]/u.test(text)
  if (hadPrefix) text = text.slice(1)
  if (text.length === 0) fail("A leading v needs a version after it.")

  let build: Array<string> = []
  const plus = text.indexOf("+")
  if (plus >= 0) {
    const buildText = text.slice(plus + 1)
    text = text.slice(0, plus)
    if (buildText.length === 0) fail("Build metadata after + must not be empty.")
    build = buildText.split(".")
    for (const identifier of build) {
      if (!IDENTIFIER.test(identifier)) {
        fail(`Build metadata "${identifier}" must use letters, digits or hyphens.`)
      }
    }
  }

  let prerelease: Array<string> = []
  const dash = text.indexOf("-")
  if (dash >= 0) {
    const prereleaseText = text.slice(dash + 1)
    text = text.slice(0, dash)
    if (prereleaseText.length === 0) fail("A prerelease after - must not be empty.")
    prerelease = prereleaseText.split(".")
    for (const identifier of prerelease) {
      if (!IDENTIFIER.test(identifier)) {
        fail(`Prerelease identifier "${identifier}" must use letters, digits or hyphens.`)
      }
      if (!PRE_RELEASE_ID.test(identifier)) {
        fail(`Prerelease numeric identifier "${identifier}" cannot have leading zeros.`)
      }
    }
  }

  const core = text.split(".")
  if (core.length !== 3) {
    fail("A semantic version needs exactly major.minor.patch, for example 1.2.3.")
  }
  const [majorText, minorText, patchText] = core
  for (const [label, value] of [
    ["Major", majorText],
    ["Minor", minorText],
    ["Patch", patchText],
  ] as const) {
    if (value === undefined || !NUMERIC_CORE.test(value)) {
      fail(`${label} must be zero or a positive integer without leading zeros.`)
    }
  }
  const major = BigInt(majorText ?? "0")
  const minor = BigInt(minorText ?? "0")
  const patch = BigInt(patchText ?? "0")
  return {
    version: formatVersion(major, minor, patch, prerelease, build),
    major,
    minor,
    patch,
    prerelease,
    build,
    hadPrefix,
  }
}

const compareBigInt = (left: bigint, right: bigint): -1 | 0 | 1 =>
  left < right ? -1 : left > right ? 1 : 0

const compareIdentifier = (left: string, right: string): -1 | 0 | 1 => {
  const leftNumeric = NUMERIC_IDENTIFIER.test(left)
  const rightNumeric = NUMERIC_IDENTIFIER.test(right)
  if (leftNumeric && rightNumeric) {
    return compareBigInt(BigInt(left), BigInt(right))
  }
  if (leftNumeric) return -1
  if (rightNumeric) return 1
  return left < right ? -1 : left > right ? 1 : 0
}

/** Compare precedence; build metadata never affects the result. */
export const compareSemVer = (left: SemVer, right: SemVer): -1 | 0 | 1 => {
  const core = compareBigInt(left.major, right.major)
  if (core !== 0) return core
  const minor = compareBigInt(left.minor, right.minor)
  if (minor !== 0) return minor
  const patch = compareBigInt(left.patch, right.patch)
  if (patch !== 0) return patch
  if (left.prerelease.length === 0 && right.prerelease.length === 0) return 0
  if (left.prerelease.length === 0) return 1
  if (right.prerelease.length === 0) return -1
  const length = Math.max(left.prerelease.length, right.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const leftId = left.prerelease[index]
    const rightId = right.prerelease[index]
    if (leftId === undefined) return -1
    if (rightId === undefined) return 1
    const order = compareIdentifier(leftId, rightId)
    if (order !== 0) return order
  }
  return 0
}

const bumpPrerelease = (version: SemVer, identifiers: ReadonlyArray<string>): string => {
  const next = [...identifiers]
  const last = next.at(-1)
  if (last !== undefined && NUMERIC_IDENTIFIER.test(last)) {
    next[next.length - 1] = (BigInt(last) + 1n).toString()
  } else {
    next.push("0")
  }
  return formatVersion(version.major, version.minor, version.patch, next, [])
}

export const incrementSemVer = (version: SemVer, type: ReleaseType): string => {
  switch (type) {
    case "major": {
      const major =
        version.minor !== 0n || version.patch !== 0n || version.prerelease.length === 0
          ? version.major + 1n
          : version.major
      return formatVersion(major, 0n, 0n, [], [])
    }
    case "minor": {
      const minor =
        version.patch !== 0n || version.prerelease.length === 0 ? version.minor + 1n : version.minor
      return formatVersion(version.major, minor, 0n, [], [])
    }
    case "patch":
      return formatVersion(
        version.major,
        version.minor,
        version.prerelease.length === 0 ? version.patch + 1n : version.patch,
        [],
        [],
      )
    case "premajor":
      return formatVersion(version.major + 1n, 0n, 0n, ["alpha", "0"], [])
    case "preminor":
      return formatVersion(version.major, version.minor + 1n, 0n, ["alpha", "0"], [])
    case "prepatch":
      return formatVersion(version.major, version.minor, version.patch + 1n, ["alpha", "0"], [])
    case "prerelease":
      return version.prerelease.length === 0
        ? formatVersion(version.major, version.minor, version.patch + 1n, ["alpha", "0"], [])
        : bumpPrerelease(version, version.prerelease)
    case "release":
      return formatVersion(version.major, version.minor, version.patch, [], [])
    default: {
      const exhaustive: never = type
      return exhaustive
    }
  }
}

export const releaseOptions = (
  version: SemVer,
): ReadonlyArray<{
  readonly type: ReleaseType
  readonly label: string
  readonly version: string
}> =>
  RELEASE_TYPES.map((type) => ({
    type,
    label: RELEASE_LABELS[type],
    version: incrementSemVer(version, type),
  }))
