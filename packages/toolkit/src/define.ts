import type { CategoryId, ToolSampleKind } from "@liteutils/domain"
import type { Block, Result } from "./blocks.ts"
import type { Fields, ValuesOf } from "./fields.ts"
import type { IconName } from "./icons.ts"
import type { AcceptToken, TextFormat } from "./ports.ts"

export type Kind = "compute" | "job" | "workspace"

/** Existing sample kinds from `@liteutils/domain`. */
export type SampleKind = ToolSampleKind

export interface PresetCopy {
  /** At least one, original copy. */
  readonly faq: ReadonlyArray<{ readonly q: string; readonly a: string }>
  /** Two to five short steps. */
  readonly howTo?: ReadonlyArray<string>
  /** One concrete run. */
  readonly example?: string
}

export interface Preset<V> {
  /** Stable URL; never rename without `legacySlugs`. */
  readonly slug: string
  /** Plain and searchable: "Merge PDF", "Compound Interest". */
  readonly name: string
  /** At most 120 characters, original. */
  readonly description: string
  readonly category: CategoryId
  readonly alsoIn?: ReadonlyArray<CategoryId>
  /** What people type; synonyms welcome. */
  readonly keywords: ReadonlyArray<string>
  /** Defaults to the implementation icon. */
  readonly icon?: IconName
  readonly featured?: boolean
  /** Starting values. */
  readonly defaults?: Partial<V>
  /** Fixed and hidden values. */
  readonly locked?: Partial<V>
  readonly seo?: { readonly title?: string; readonly description?: string }
  readonly copy: PresetCopy
  /** Old URLs that 301 here. */
  readonly legacySlugs?: ReadonlyArray<string>
}

interface MetaBase<F extends Fields> {
  /** Folder name, kebab-case. */
  readonly id: string
  readonly icon: IconName
  readonly fields: F
  readonly presets: readonly [Preset<ValuesOf<F>>, ...ReadonlyArray<Preset<ValuesOf<F>>>]
  /** Default 1; bump when a field id, type or meaning changes. */
  readonly version?: number
  readonly migrate?: (
    old: Readonly<Record<string, unknown>>,
    from: number,
  ) => Record<string, unknown>
  /** Required when the implementation replaces a legacy tool. */
  readonly legacyOptions?: (
    options: Readonly<Record<string, string>>,
    legacySlug: string,
  ) => Partial<ValuesOf<F>>
  /** Opt out of recipes and stacks (rare). */
  readonly chain?: false
}

export interface ComputeMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "compute"
  readonly layout?: "form" | "split-text" | "hero"
  readonly nondeterministic?: boolean
  /** Text formats a primary text field takes from a dropped file. */
  readonly accepts?: ReadonlyArray<AcceptToken>
  /** Format of `primaryText` when chained; default "text". */
  readonly output?: TextFormat
}

export interface FileAccept {
  readonly tokens: ReadonlyArray<AcceptToken>
  readonly mimes: ReadonlyArray<string>
  readonly extensions: ReadonlyArray<string>
  readonly multiple: boolean
  readonly min?: number
  readonly max?: number
}

export interface JobMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "job"
  readonly accepts: FileAccept
  readonly sample?: SampleKind
  /** "Merge", "Compress", "Convert". */
  readonly primaryAction: string
  /** Re-run on field change for small inputs. */
  readonly live?: boolean
  /** What `run()` returns, for chaining. */
  readonly produces: Produces
}

/** What a job (or a workspace batch run) gives the next step. */
export type Produces =
  | {
      readonly type: "files"
      readonly tokens: ReadonlyArray<AcceptToken>
      readonly arity: "one" | "many"
    }
  | { readonly type: "text"; readonly format: TextFormat }

export interface WorkspaceMeta<F extends Fields> extends MetaBase<F> {
  readonly kind: "workspace"
  readonly accepts?: FileAccept
  readonly sample?: SampleKind
  /** Required when the definition has `batch`. */
  readonly produces?: Produces
}

/**
 * The meta argument is kept generic so `Fields` and preset values stay tied
 * together. The generator loads `meta.ts` with Node's type stripping.
 */
export const defineMeta = <
  const F extends Fields,
  M extends ComputeMeta<F> | JobMeta<F> | WorkspaceMeta<F>,
>(
  meta: M & { fields: F },
): M => meta

export interface ComputeContext {
  readonly now: Date
  /** Crypto-backed in the browser; only when `meta.nondeterministic`. */
  readonly random: () => number
  readonly presetSlug: string
  readonly locale: string
}

/** An `effect/ui` result view; opaque here so the toolkit stays UI-free. */
export type CustomResultView = unknown

export interface ComputeDefinition<F extends Fields> {
  readonly meta: ComputeMeta<F>
  readonly compute: (values: ValuesOf<F>, ctx: ComputeContext) => Result
  readonly actions?: Readonly<
    Record<
      string,
      {
        /** "Download PDF", "Download PNG". */
        readonly label: string
        readonly run: (
          values: ValuesOf<F>,
          ctx: ComputeContext,
        ) => Promise<Extract<Block, { kind: "file" }>>
      }
    >
  >
  /** Optional; loaded lazily. */
  readonly view?: () => Promise<{ readonly default: CustomResultView }>
}

export interface JobContext {
  /** Check between steps; throw a DOMException "AbortError" when aborted. */
  readonly signal: AbortSignal
  readonly progress: (pct: number, stage: string) => void
}

export interface JobDefinition<F extends Fields> {
  readonly meta: JobMeta<F>
  readonly runsIn: "worker" | "main"
  readonly run: (
    input: {
      readonly files: ReadonlyArray<File>
      readonly values: ValuesOf<F>
      readonly presetSlug: string
    },
    ctx: JobContext,
  ) => Promise<Result>
  /** Main thread, per staged file: "12 pages", "1920 × 1080". */
  readonly inspect?: (
    file: File,
  ) => Promise<ReadonlyArray<{ readonly label: string; readonly value: string }>>
}

/** An `effect/ui` workspace component; opaque here so the toolkit stays UI-free. */
export type WorkspaceComponent = unknown

/**
 * The non-interactive run of a workspace (CONTRACTS §6). It has a job's
 * signature plus where it runs, because a batch is a recipe step and a stack
 * item like any job.
 */
export interface WorkspaceBatch<F extends Fields> {
  readonly runsIn: "worker" | "main"
  readonly run: JobDefinition<F>["run"]
}

export interface WorkspaceDefinition<F extends Fields> {
  readonly meta: WorkspaceMeta<F>
  readonly component: () => Promise<{ readonly default: WorkspaceComponent }>
  /**
   * Optional non-interactive run with the same signature as a job's `run`.
   * Only workspaces with `batch` can be recipe steps or stacked.
   */
  readonly batch?: WorkspaceBatch<F>
}

export const defineCompute = <F extends Fields>(
  meta: ComputeMeta<F>,
  impl: Omit<ComputeDefinition<F>, "meta">,
): ComputeDefinition<F> => ({ meta, ...impl })

export const defineJob = <F extends Fields>(
  meta: JobMeta<F>,
  impl: Omit<JobDefinition<F>, "meta">,
): JobDefinition<F> => ({ meta, ...impl })

export const defineWorkspace = <F extends Fields>(
  meta: WorkspaceMeta<F>,
  impl: Omit<WorkspaceDefinition<F>, "meta">,
): WorkspaceDefinition<F> => ({ meta, ...impl })

/** How a built-in recipe hands its final items to the visitor. */
export type RecipeDeliver = "auto" | "zip" | "files" | "desk" | "folder"

export interface RecipeOutputDefinition {
  /** Keep the four placeholders the delivery engine understands. */
  readonly naming?: string
  readonly deliver?: RecipeDeliver
}

export interface RecipeStepDefinition {
  /** A preset slug, never another recipe. */
  readonly tool: string
  readonly values?: Readonly<Record<string, unknown>>
  readonly mode?: "each" | "all"
  /** Field ids shown before every run. */
  readonly ask?: ReadonlyArray<string>
  /**
   * Built-in recipes only: run one frozen legacy page as a step until its
   * replacement is ported. The generator checks the frozen manifest and every
   * option; ordinary presets cannot opt in.
   */
  readonly allowLegacy?: true
}

export interface RecipeCopy extends PresetCopy {
  /** Two to five short steps, required on a public recipe page. */
  readonly howTo: ReadonlyArray<string>
}

/** One public, read-only recipe, authored in `packages/recipes`. */
export interface BuiltinRecipeDefinition {
  readonly slug: string
  /** Plain and searchable: "Make Images Web-Ready". */
  readonly name: string
  /** At most 120 characters, original. */
  readonly description: string
  readonly category: CategoryId
  /** What people type; synonyms welcome. */
  readonly keywords: ReadonlyArray<string>
  /** One or more steps, in order. */
  readonly steps: ReadonlyArray<RecipeStepDefinition>
  readonly output?: RecipeOutputDefinition
  readonly copy: RecipeCopy
  readonly featured?: boolean
}

/**
 * Marks a public built-in recipe. Loading and validation belong to the
 * catalog generator, so this stays a small, UI-free identity helper.
 */
export const defineRecipe = <const R extends BuiltinRecipeDefinition>(recipe: R): R => recipe
