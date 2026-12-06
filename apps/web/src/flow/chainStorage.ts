/**
 * The chain session (UI_SPEC §7.1): the steps a visitor reached with
 * "Then →", their typed values and the input staged for the step they are on.
 *
 * It lives in `sessionStorage`, so it survives a reload, stays scoped to this
 * tab, and is gone when the tab closes. File bytes never enter it; a step only
 * keeps the workspace ids, names and sizes needed to restage files while the
 * tab is still open. This module deliberately has no flow/catalog imports so
 * the eager shell can read the breadcrumb without loading the recipe code.
 */

export const CHAIN_STORAGE_KEY = "liteutils-chain-session-v1"
/** Fired after every session write; the shell re-reads the breadcrumb. */
export const CHAIN_CHANGED_EVENT = "liteutils:chain-changed"
/** A legacy page asks the shell to add files to the existing staged list. */
export const CHAIN_FILES_EVENT = "liteutils:chain-files"

export type ChainKind = "compute" | "job" | "workspace" | "legacy"

export interface ChainFile {
  readonly id: string
  readonly name: string
  readonly size: number
  readonly mime: string
  readonly lastModified: number
}

export type ChainStaged =
  | { readonly type: "text"; readonly text: string; readonly format: string }
  | { readonly type: "files"; readonly files: ReadonlyArray<ChainFile> }

export interface ChainStep {
  readonly id: string
  readonly tool: string
  readonly name: string
  readonly impl: string
  readonly kind: ChainKind
  readonly v: number
  readonly values: Readonly<Record<string, unknown>>
  /** A step opened by a "Then →" click before its host consumed the input. */
  readonly staged?: ChainStaged
  /** Legacy pages keep their separate text pane outside `values`. */
  readonly text?: string
  /** Files the step is already working on, so a reload can restage them. */
  readonly files?: ReadonlyArray<ChainFile>
}

export interface ChainSession {
  readonly version: 1
  readonly id: string
  readonly steps: ReadonlyArray<ChainStep>
  readonly updatedAt: number
}

export interface ChainStepInput {
  readonly tool: string
  readonly name: string
  readonly impl: string
  readonly kind: ChainKind
  readonly v: number
  readonly values: Readonly<Record<string, unknown>>
}

/** The serializable view the App keeps for the header breadcrumb. */
export interface ChainCrumb {
  readonly id: string
  readonly tool: string
  readonly name: string
}

export interface ChainSeed {
  readonly values: Readonly<Record<string, unknown>>
  readonly staged: ChainStaged | null
  readonly text: string | null
  readonly files: ReadonlyArray<ChainFile>
}

const MAX_STEPS = 12

const hasStorage = (): boolean => {
  try {
    return typeof sessionStorage !== "undefined"
  } catch {
    // Some embedded contexts throw on access to the storage object itself.
    return false
  }
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isChainFile = (value: unknown): value is ChainFile =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  typeof value["name"] === "string" &&
  typeof value["size"] === "number" &&
  typeof value["mime"] === "string" &&
  typeof value["lastModified"] === "number"

const stagedOf = (value: unknown): ChainStaged | undefined => {
  if (!isRecord(value) || typeof value["type"] !== "string") return undefined
  if (value["type"] === "text" && typeof value["text"] === "string") {
    return {
      type: "text",
      text: value["text"],
      format: typeof value["format"] === "string" ? value["format"] : "text",
    }
  }
  if (value["type"] === "files" && Array.isArray(value["files"])) {
    const files = value["files"].filter(isChainFile)
    if (files.length !== value["files"].length) return undefined
    return { type: "files", files }
  }
  return undefined
}

const stepOf = (value: unknown): ChainStep | undefined => {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    typeof value["tool"] !== "string" ||
    typeof value["name"] !== "string" ||
    typeof value["impl"] !== "string" ||
    typeof value["kind"] !== "string" ||
    typeof value["v"] !== "number" ||
    !isRecord(value["values"])
  ) {
    return undefined
  }
  const kind = value["kind"]
  if (kind !== "compute" && kind !== "job" && kind !== "workspace" && kind !== "legacy") {
    return undefined
  }
  const staged = stagedOf(value["staged"])
  const files = Array.isArray(value["files"]) ? value["files"].filter(isChainFile) : []
  return {
    id: value["id"],
    tool: value["tool"],
    name: value["name"],
    impl: value["impl"],
    kind,
    v: value["v"],
    values: value["values"],
    ...(staged === undefined ? {} : { staged }),
    ...(typeof value["text"] === "string" ? { text: value["text"] } : {}),
    ...(files.length > 0 ? { files } : {}),
  }
}

const decode = (raw: string | null): ChainSession | null => {
  if (raw === null) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      !isRecord(parsed) ||
      parsed["version"] !== 1 ||
      typeof parsed["id"] !== "string" ||
      !Array.isArray(parsed["steps"])
    ) {
      return null
    }
    const steps = parsed["steps"].map(stepOf).filter((step) => step !== undefined)
    if (steps.length === 0) return null
    return {
      version: 1,
      id: parsed["id"],
      steps,
      updatedAt:
        typeof parsed["updatedAt"] === "number" && Number.isFinite(parsed["updatedAt"])
          ? parsed["updatedAt"]
          : 0,
    }
  } catch {
    return null
  }
}

export const readChainSession = (): ChainSession | null => {
  if (!hasStorage()) return null
  try {
    return decode(sessionStorage.getItem(CHAIN_STORAGE_KEY))
  } catch {
    return null
  }
}

const notify = (): void => {
  if (typeof document === "undefined") return
  document.dispatchEvent(new Event(CHAIN_CHANGED_EVENT))
}

const writeChainSession = (session: ChainSession | null): void => {
  if (!hasStorage()) return
  try {
    if (session === null || session.steps.length === 0) {
      sessionStorage.removeItem(CHAIN_STORAGE_KEY)
    } else {
      sessionStorage.setItem(
        CHAIN_STORAGE_KEY,
        JSON.stringify({ ...session, steps: session.steps.slice(-MAX_STEPS) }),
      )
    }
  } catch {
    // A full storage leaves the in-memory chain working until the next write.
  }
  notify()
}

export const clearChainSession = (): void => writeChainSession(null)

const newSession = (steps: ReadonlyArray<ChainStep>): ChainSession => ({
  version: 1,
  id: crypto.randomUUID(),
  steps,
  updatedAt: Date.now(),
})

const updated = (session: ChainSession, steps: ReadonlyArray<ChainStep>): ChainSession => ({
  ...session,
  steps,
  updatedAt: Date.now(),
})

const stepFrom = (input: ChainStepInput): ChainStep => ({
  id: crypto.randomUUID(),
  tool: input.tool,
  name: input.name,
  impl: input.impl,
  kind: input.kind,
  v: input.v,
  values: { ...input.values },
})

/** The step the visitor is on, when the chain's last step is this tool. */
export const chainStepFor = (slug: string): ChainStep | undefined => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  return last?.tool === slug ? last : undefined
}

export const chainSummary = (): ReadonlyArray<ChainCrumb> =>
  (readChainSession()?.steps ?? []).map((step) => ({
    id: step.id,
    tool: step.tool,
    name: step.name,
  }))

/** Seed a host on mount; null means this page is not the chain's active step. */
export const chainSeedFor = (slug: string): ChainSeed | null => {
  const step = chainStepFor(slug)
  if (step === undefined) return null
  return {
    values: { ...step.values },
    staged: step.staged ?? null,
    text: step.text ?? null,
    files: step.files ?? [],
  }
}

/**
 * Update the active step after a host decoded its values. A no-op when the
 * page is not part of the chain, so ordinary tool pages never create one.
 */
export const adoptChainValues = (
  slug: string,
  values: Readonly<Record<string, unknown>>,
  meta: { readonly impl?: string; readonly kind?: ChainKind; readonly v?: number } = {},
): boolean => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  if (session === null || last === undefined || last.tool !== slug) return false
  const next: ChainStep = {
    ...last,
    values: { ...values },
    ...(meta.impl === undefined ? {} : { impl: meta.impl }),
    ...(meta.kind === undefined ? {} : { kind: meta.kind }),
    ...(meta.v === undefined ? {} : { v: meta.v }),
  }
  writeChainSession(updated(session, [...session.steps.slice(0, -1), next]))
  return true
}

export const adoptChainFiles = (slug: string, files: ReadonlyArray<ChainFile>): boolean => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  if (session === null || last === undefined || last.tool !== slug) return false
  writeChainSession(
    updated(session, [
      ...session.steps.slice(0, -1),
      { ...last, ...(files.length === 0 ? {} : { files: [...files] }) },
    ]),
  )
  return true
}

export const adoptChainText = (slug: string, text: string): boolean => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  if (session === null || last === undefined || last.tool !== slug) return false
  writeChainSession(updated(session, [...session.steps.slice(0, -1), { ...last, text }]))
  return true
}

/** Read and remove the one-shot input staged for a freshly opened step. */
export const consumeChainStaged = (slug: string): ChainStaged | null => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  if (session === null || last === undefined || last.tool !== slug || last.staged === undefined) {
    return null
  }
  const { staged, ...rest } = last
  const kept: ChainStep = rest
  writeChainSession(updated(session, [...session.steps.slice(0, -1), kept]))
  return staged
}

/**
 * Keep the active step's current values in the session. If the page is not the
 * chain's active step nothing is created; saving and choosing call
 * `ensureChainStep` first.
 */
export const recordChainValues = (
  slug: string,
  values: Readonly<Record<string, unknown>>,
  meta: { readonly impl?: string; readonly kind?: ChainKind; readonly v?: number } = {},
): void => {
  adoptChainValues(slug, values, meta)
}

/** Start a chain at the current tool, or update it when it is already there. */
export const ensureChainStep = (input: ChainStepInput): ChainStep => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  if (session !== null && last !== undefined && last.tool === input.tool) {
    const step: ChainStep = { ...last, ...input, values: { ...input.values } }
    writeChainSession(updated(session, [...session.steps.slice(0, -1), step]))
    return step
  }
  const step = stepFrom(input)
  writeChainSession(newSession([step]))
  return step
}

/**
 * Push the target step a "Then →" click opens. When the current step is the
 * session's last step the chain grows; otherwise a new chain starts at the
 * current tool so a stray page never inherits an old trail.
 */
export const pushChainStep = (
  from: ChainStepInput,
  target: {
    readonly tool: string
    readonly name: string
    readonly impl: string
    readonly kind: ChainKind
    readonly v: number
  },
  staged?: ChainStaged,
): ChainStep => {
  const session = readChainSession()
  const last = session?.steps.at(-1)
  const base = ensureStepWithoutWrite(session, from, last)
  const targetStep: ChainStep = {
    id: crypto.randomUUID(),
    tool: target.tool,
    name: target.name,
    impl: target.impl,
    kind: target.kind,
    v: target.v,
    values: {},
    ...(staged === undefined ? {} : { staged }),
  }
  writeChainSession(newSession([...base, targetStep]))
  return targetStep
}

const ensureStepWithoutWrite = (
  session: ChainSession | null,
  from: ChainStepInput,
  last: ChainStep | undefined,
): ReadonlyArray<ChainStep> => {
  if (session !== null && last !== undefined && last.tool === from.tool) {
    return [...session.steps.slice(0, -1), { ...last, ...from, values: { ...from.values } }]
  }
  return [stepFrom(from)]
}

/** A breadcrumb click goes back to an earlier step, dropping what followed. */
export const truncateChainTo = (stepId: string): void => {
  const session = readChainSession()
  if (session === null) return
  const index = session.steps.findIndex((step) => step.id === stepId)
  if (index < 0) return
  writeChainSession(updated(session, session.steps.slice(0, index + 1)))
}

/** Manual branch: drop every step after the current one and keep the chain. */
export const chainTargetTools = (): ReadonlyArray<string> =>
  (readChainSession()?.steps ?? []).map((step) => step.tool)
