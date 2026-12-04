import { Component, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import {
  EngineId,
  FileArtifact,
  ToolArchetype,
  ToolInputMode,
  inputModeUsesFiles,
  inputModeUsesText,
  type ToolPipelineInput,
} from "@liteutils/domain"
import { relatedTools, toolHref } from "@liteutils/tools-catalog"
import { subscribeSnapshots } from "@liteutils/ui-bridge"
import { ToolPipeline, ToolPipelineDispatch } from "./layers/ToolPipelineActor.ts"

const StagedFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Finite,
})
type StagedFile = typeof StagedFile.Type

const PipelineStatus = Schema.Literals([
  "idle",
  "preparingEngine",
  "processing",
  "completed",
  "failed",
  "cancelled",
])
type PipelineStatus = typeof PipelineStatus.Type

const Model = Schema.Struct({
  text: Schema.String,
  status: PipelineStatus,
  progress: Schema.Finite,
  stage: Schema.String,
  outputs: Schema.Array(FileArtifact),
  error: Schema.NullOr(Schema.String),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  TextChanged: { text: Schema.String },
  Run: {},
  Cancel: {},
  Reset: {},
  PipelineChanged: {
    status: PipelineStatus,
    progress: Schema.Finite,
    stage: Schema.String,
    outputs: Schema.Array(FileArtifact),
    error: Schema.NullOr(Schema.String),
  },
})
type Message = typeof Message.Type

const Props = Schema.Struct({
  slug: Schema.String,
  engineId: EngineId,
  archetype: ToolArchetype,
  inputMode: ToolInputMode,
  timeoutMs: Schema.Finite,
  staged: Schema.Array(StagedFile),
})
type Props = typeof Props.Type

const ARCHETYPE_LABELS: Readonly<Record<ToolArchetype, string>> = {
  "file-pipeline": "File pipeline",
  "text-transform": "Text transform",
  "calculator-generator": "Calculator / generator",
  inspector: "Inspector",
  "diff-compare": "Compare",
  "document-builder": "Document builder",
  studio: "Studio",
  lookup: "Lookup",
}

const isRunning = (status: PipelineStatus): boolean =>
  status === "preparingEngine" || status === "processing"

const canReset = (status: PipelineStatus): boolean =>
  status === "completed" || status === "failed" || status === "cancelled"

const hasRequiredInput = (props: Props, model: Model): boolean => {
  if (inputModeUsesFiles(props.inputMode) && props.staged.length === 0) return false
  if (inputModeUsesText(props.inputMode) && model.text.trim().length === 0) return false
  return true
}

const inputHint = (props: Props): string => {
  const files = inputModeUsesFiles(props.inputMode)
  const text = inputModeUsesText(props.inputMode)
  if (files && text) return "Stage a file and paste text to enable the run button."
  if (files) return "Stage a file to enable the run button."
  if (text) return "Paste text to enable the run button."
  return ""
}

const runLabel = (status: PipelineStatus): string => {
  switch (status) {
    case "failed":
      return "Retry"
    case "completed":
    case "cancelled":
      return "Run again"
    default:
      return "Run locally"
  }
}

const statusLabel = (model: Model): string => {
  switch (model.status) {
    case "preparingEngine":
      return "Loading engine"
    case "processing":
      return model.stage.length > 0 ? model.stage : "Running"
    case "completed":
      return "Completed locally"
    case "failed":
      return "Run failed"
    case "cancelled":
      return "Cancelled"
    default:
      return "Idle"
  }
}

const ToolPageFrameView = Html.component({
  name: "ToolPageFrame",
  props: Props,
  model: Model,
  message: Message,
}).make({
  init: () => ({
    text: "",
    status: "idle",
    progress: 0,
    stage: "",
    outputs: [],
    error: null,
  }),
  update: ($, message) => {
    switch (message._tag) {
      case "TextChanged":
        return { ...$.model, text: message.text }
      case "Run":
        return hasRequiredInput($.props, $.model)
          ? $.run(
              ToolPipelineDispatch.make({
                event: {
                  type: "RUN",
                  inputIds: $.props.staged.map((file) => file.id),
                  options: { text: $.model.text },
                },
              }),
            )
          : $.model
      case "Cancel":
        return $.run(ToolPipelineDispatch.make({ event: { type: "CANCEL" } }))
      case "Reset":
        return $.set({
          ...$.model,
          status: "idle",
          progress: 0,
          stage: "",
          outputs: [],
          error: null,
        }).run(ToolPipelineDispatch.make({ event: { type: "RESET" } }))
      case "PipelineChanged":
        return {
          ...$.model,
          status: message.status,
          progress: message.progress,
          stage: message.stage,
          outputs: [...message.outputs],
          error: message.error,
        }
      default:
        return $.model
    }
  },
  subscriptions: () => [
    subscribeSnapshots("tool-pipeline", ToolPipeline, (snapshot) => {
      const status: PipelineStatus = snapshot.matches("preparingEngine")
        ? "preparingEngine"
        : snapshot.matches("processing")
          ? "processing"
          : snapshot.matches("completed")
            ? "completed"
            : snapshot.matches("failed")
              ? "failed"
              : snapshot.matches("cancelled")
                ? "cancelled"
                : "idle"

      return Message.PipelineChanged({
        status,
        progress: snapshot.context.progress,
        stage: snapshot.context.stage,
        outputs: snapshot.context.outputs,
        error: snapshot.context.error,
      })
    }),
  ],
  view: (h, model) => {
    const related = relatedTools(h.props.slug)
    const running = isRunning(model.status)
    const usesFiles = inputModeUsesFiles(h.props.inputMode)
    const usesText = inputModeUsesText(h.props.inputMode)
    const ready = hasRequiredInput(h.props, model)

    return h.section.class("tool-workbench").children(
      h.div.class("workbench-head").children(
        h.div.children(
          h.p.class("eyebrow").children("Workbench"),
          h.h2.children(
            `${h.props.engineId} engine · ${ARCHETYPE_LABELS[h.props.archetype]} · local execution`,
          ),
        ),
        h.div.class("workbench-actions").children(
          Button(h, {
            props: { disabled: running || !ready },
            onPress: Message.Run(),
          })
            .class("primary-button")
            .children(running ? "Running…" : runLabel(model.status)),
          Button(h, {
            props: { disabled: !running },
            onPress: Message.Cancel(),
          })
            .class("secondary-button")
            .children("Cancel"),
          Button(h, {
            props: { disabled: !canReset(model.status) },
            onPress: Message.Reset(),
          })
            .class("secondary-button")
            .children("Reset"),
        ),
      ),
      h.div.class("progress-row").children(
        h.div
          .class("progress-track")
          .children(h.div.class("progress-fill").attr("style", `width:${model.progress}%`)),
        h.span
          .class("progress-label")
          .attr("role", "status")
          .children(`${Math.round(model.progress)}% · ${statusLabel(model)}`),
      ),
      h.div.class("workbench-grid").children(
        h.div.class("workspace-panel").children(
          ...(usesText
            ? [
                h.label.attr("for", "tool-text-input").children("Text input"),
                h.textarea
                  .id("tool-text-input")
                  .class("tool-text-input")
                  .attr("aria-label", "Tool input")
                  .attr("placeholder", "Paste or type here. It never leaves this tab.")
                  .value(model.text)
                  .on("input", ({ value }) => Message.TextChanged({ text: value })),
              ]
            : []),
          ...(usesFiles
            ? [
                h.h3.children("Workspace"),
                h.props.staged.length === 0
                  ? h.p
                      .class("muted")
                      .children("No files staged. Drop a file or use the header picker.")
                  : h.ul
                      .class("staged-list")
                      .children(
                        ...h.props.staged.map((file) =>
                          h.li
                            .key(file.id)
                            .children(
                              h.span.children(file.name),
                              h.span
                                .class("muted")
                                .children(`${Math.max(1, Math.round(file.size / 1024))} KB`),
                            ),
                        ),
                      ),
              ]
            : []),
          !usesFiles && !usesText
            ? h.p
                .class("muted")
                .children("This tool needs no input. Press Run to compute the result.")
            : null,
          !ready ? h.p.class("muted").children(inputHint(h.props)) : null,
        ),
        h.div
          .class("chain-panel")
          .children(
            h.h3.children("Outputs"),
            model.outputs.length === 0
              ? h.p
                  .class("muted")
                  .children(
                    "Completed runs appear here and are handed to the workspace for the next tool in the chain.",
                  )
              : h.ul
                  .class("output-list")
                  .children(
                    ...model.outputs.map((artifact) =>
                      h.li
                        .key(artifact.id)
                        .children(
                          artifact.objectUrl === undefined
                            ? h.span.children(artifact.name)
                            : h.a
                                .attr("href", artifact.objectUrl)
                                .attr("download", artifact.name)
                                .children(artifact.name),
                          h.span
                            .class("muted")
                            .children(`${Math.max(1, Math.round(artifact.size / 1024))} KB`),
                        ),
                    ),
                  ),
            h.h3.children("Chain this output"),
            related.length === 0
              ? h.p.class("muted").children("No related tools yet.")
              : h.ul
                  .class("related-list")
                  .children(
                    ...related.map((relatedTool) =>
                      h.li
                        .key(relatedTool.slug)
                        .children(
                          h.a.attr("href", toolHref(relatedTool.slug)).children(relatedTool.name),
                        ),
                    ),
                  ),
          ),
      ),
      model.error === null
        ? null
        : h.div
            .class("tool-error")
            .attr("role", "alert")
            .children(h.strong.children("The tool did not finish."), h.p.children(model.error)),
    )
  },
})

/**
 * The provider is deliberately per instance: a tool page owns its actor, and
 * the actor's Scope closes when the page unmounts. The key at the call site
 * (`tool.slug`) is what makes a navigation replace the actor instead of
 * reusing the previous tool's lifecycle.
 */
export const ToolPageFrame = Component.provide(
  ToolPageFrameView,
  (props: Props): ReturnType<typeof ToolPipelineDispatch.layer> =>
    ToolPipelineDispatch.layer({
      toolSlug: props.slug,
      engineId: props.engineId,
      timeoutMs: props.timeoutMs,
    } satisfies ToolPipelineInput),
)
