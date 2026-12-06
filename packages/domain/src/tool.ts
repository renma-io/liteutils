import { Schema } from "effect"
import { LegacyDrawerId } from "./categories.ts"
import { FileArtifact } from "./artifact.ts"

export const ENGINE_IDS = [
  "native",
  "data",
  "text",
  "pdf",
  "image",
  "media",
  "ocr",
  "archive",
] as const

export const EngineId = Schema.Literals(ENGINE_IDS)
export type EngineId = typeof EngineId.Type

/**
 * The runtime shape of a tool. The archetype selects the workbench template
 * and the lifecycle; it is metadata, not implementation. Implementations stay
 * in lazy `ToolModule` chunks so the eager catalog remains serializable.
 */
export const TOOL_ARCHETYPES = [
  "file-pipeline",
  "text-transform",
  "calculator-generator",
  "inspector",
  "diff-compare",
  "document-builder",
  "studio",
  "lookup",
] as const

export const ToolArchetype = Schema.Literals(TOOL_ARCHETYPES)
export type ToolArchetype = typeof ToolArchetype.Type

export const TOOL_INPUT_MODES = ["files", "text", "files+text", "none"] as const
export const ToolInputMode = Schema.Literals(TOOL_INPUT_MODES)
export type ToolInputMode = typeof ToolInputMode.Type

export const TOOL_CAPABILITIES = [
  "local-only",
  "network-opt-in",
  "live-clock",
  "web-audio",
  "wasm-mt",
  "opfs-large",
] as const

export const ToolCapability = Schema.Literals(TOOL_CAPABILITIES)
export type ToolCapability = typeof ToolCapability.Type

export const inputModeUsesFiles = (mode: ToolInputMode): boolean =>
  mode === "files" || mode === "files+text"

export const inputModeUsesText = (mode: ToolInputMode): boolean =>
  mode === "text" || mode === "files+text"

/**
 * Form controls rendered by the generic workbench. Every value is stored as a
 * string in the model and decoded by the tool. This keeps the eager manifest
 * serializable and lets one workbench cover every calculator in the catalog.
 */
export const TOOL_FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "select",
  "checkbox",
  "color",
  "range",
] as const

export const ToolFieldType = Schema.Literals(TOOL_FIELD_TYPES)
export type ToolFieldType = typeof ToolFieldType.Type

export const ToolFieldOption = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
})
export type ToolFieldOption = typeof ToolFieldOption.Type

export const ToolField = Schema.Struct({
  id: Schema.String,
  type: ToolFieldType,
  label: Schema.String,
  hint: Schema.optional(Schema.String),
  placeholder: Schema.optional(Schema.String),
  defaultValue: Schema.optional(Schema.String),
  options: Schema.optional(Schema.Array(ToolFieldOption)),
  min: Schema.optional(Schema.Finite),
  max: Schema.optional(Schema.Finite),
  step: Schema.optional(Schema.Finite),
  unit: Schema.optional(Schema.String),
})
export type ToolField = typeof ToolField.Type

export const ToolFaq = Schema.Struct({
  question: Schema.String,
  answer: Schema.String,
})
export type ToolFaq = typeof ToolFaq.Type

/**
 * A sample the "Use this example" action can synthesize in the browser for a
 * file tool. Text tools populate fields instead.
 */
export const TOOL_SAMPLE_KINDS = [
  "pdf",
  "image",
  "audio",
  "video",
  "zip",
  "text",
  "csv",
  "json",
  "encrypted",
  "qr",
] as const

export const ToolSampleKind = Schema.Literals(TOOL_SAMPLE_KINDS)
export type ToolSampleKind = typeof ToolSampleKind.Type

/**
 * The eager, serializable part of a tool. The implementation is loaded lazily
 * through `@liteutils/tools-catalog/loaders` so the home page and ⌘K palette
 * never import the whole catalog at once.
 *
 * `primaryCategory` controls breadcrumbs and the canonical drawer card;
 * `categories` controls every drawer page and search facet the tool appears
 * in. Both stay on `LegacyDrawerId` because this manifest decodes the frozen
 * pre-ADR-0005 `catalog.json`; new definitions use `CategoryId` in toolkit.
 */
export const ToolManifest = Schema.Struct({
  slug: Schema.String,
  name: Schema.String,
  description: Schema.String,
  example: Schema.String,
  faq: ToolFaq,
  exampleInput: Schema.Record(Schema.String, Schema.Unknown),
  primaryCategory: LegacyDrawerId,
  categories: Schema.NonEmptyArray(LegacyDrawerId),
  keywords: Schema.Array(Schema.String),
  acceptMimes: Schema.Array(Schema.String),
  acceptExtensions: Schema.Array(Schema.String),
  sample: Schema.optional(ToolSampleKind),
  engineId: EngineId,
  archetype: ToolArchetype,
  inputMode: ToolInputMode,
  fields: Schema.Array(ToolField),
  capabilities: Schema.Array(ToolCapability),
  seoTitle: Schema.String,
  seoDescription: Schema.String,
  relatedSlugs: Schema.Array(Schema.String),
  featured: Schema.Boolean,
})
export type ToolManifest = typeof ToolManifest.Type

export const Catalog = Schema.Struct({
  categories: Schema.Array(
    Schema.Struct({
      id: LegacyDrawerId,
      name: Schema.String,
      tagline: Schema.String,
      description: Schema.String,
      accent: Schema.String,
      icon: Schema.String,
    }),
  ),
  tools: Schema.Array(ToolManifest),
})
export type Catalog = typeof Catalog.Type

export const ToolPipelineInput = Schema.Struct({
  toolSlug: Schema.String,
  engineId: EngineId,
  timeoutMs: Schema.Finite,
})
export type ToolPipelineInput = typeof ToolPipelineInput.Type

export const ToolOptions = Schema.Record(Schema.String, Schema.Unknown)
export type ToolOptions = typeof ToolOptions.Type

/**
 * XState events carry `type`, not a schema tag. Keeping the literal in the
 * schema means the event stream relayed by `createEffectEventStreamLogic`
 * type-checks against the parent machine's `schemas.events`.
 */
export const ToolProgressEvent = Schema.Struct({
  type: Schema.Literal("PROGRESS"),
  pct: Schema.Finite,
  stage: Schema.String,
})
export type ToolProgressEvent = typeof ToolProgressEvent.Type

export const ToolOutputsEvent = Schema.Struct({
  type: Schema.Literal("OUTPUTS"),
  outputs: Schema.Array(FileArtifact),
  text: Schema.String,
  /** The typed result for catalog jobs; the legacy route leaves it absent. */
  result: Schema.optional(Schema.Unknown),
})
export type ToolOutputsEvent = typeof ToolOutputsEvent.Type

export const ToolStreamEvent = Schema.Union([ToolProgressEvent, ToolOutputsEvent])
export type ToolStreamEvent = typeof ToolStreamEvent.Type

export interface ToolRunInput {
  readonly toolSlug: string
  readonly engineId: EngineId
  readonly files: ReadonlyArray<File>
  readonly text: string
  readonly options: ToolOptions
}

export const TOOL_TIMEOUT_MS = 120_000
export const WORKSPACE_QUOTA_BYTES = 512 * 1024 * 1024
