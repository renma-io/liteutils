import { Effect, Layer, Schema, Stream } from "effect"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { toText, type Result } from "@liteutils/toolkit"
import { ToolExecutor } from "@liteutils/services"
import { ToolExecutionError, type ToolStreamEvent } from "@liteutils/domain"
import { artifactOf } from "@liteutils/tools-catalog/core"
import { makeJobHost } from "../hosts/JobHost.ts"
import { runJobOnMain } from "../workers/jobRunner.ts"
import { isResult } from "../workers/jobValues.ts"
import { devJobDefinition, devJobTool } from "./jobFixture.ts"

let jobSequence = 0

/**
 * The dev route gives the production JobHost a local executor. The host and
 * pipeline are unchanged; only the definition is a fixture, so every state,
 * cancel path and result renderer is the one a ported job will use.
 */
const fixtureExecutor: Layer.Layer<ToolExecutor> = Layer.succeed(ToolExecutor, {
  run: (input) =>
    Stream.unwrap(
      Effect.sync(() => {
        jobSequence += 1
        const events = runJobOnMain(
          {
            type: "job",
            jobId: `dev-job-${jobSequence}`,
            implId: "dev-job",
            files: [...input.files],
            values: { ...input.options },
            presetSlug: "dev-job",
          },
          devJobDefinition,
        )
        return events.pipe(
          Stream.mapEffect((event): Effect.Effect<ToolStreamEvent, ToolExecutionError> => {
            if (event.type === "progress") {
              return Effect.succeed({ type: "PROGRESS", pct: event.pct, stage: event.stage })
            }
            if (event.type === "failed") {
              return Effect.fail(
                new ToolExecutionError({ toolSlug: "dev-job", message: event.message }),
              )
            }
            if (!isResult(event.result)) {
              return Effect.fail(
                new ToolExecutionError({
                  toolSlug: "dev-job",
                  message: "The fixture returned an invalid result.",
                }),
              )
            }
            const result: Result = event.result
            const files = result.blocks.flatMap((block) =>
              block.kind === "file"
                ? [new File([block.data], block.name, { type: block.mime })]
                : [],
            )
            return Effect.succeed({
              type: "OUTPUTS",
              outputs: files.map((file) => artifactOf(file)),
              text: toText(result),
              result,
            })
          }),
        )
      }),
    ),
})

const FixtureJobHost = Component.provide(
  makeJobHost(devJobDefinition, "dev-job", { tool: devJobTool }),
  () => fixtureExecutor,
)

const fallback = <Msg>(h: Html.H<Msg>) =>
  h.p.class("m-0 px-4 py-6 text-sm text-ink-3").children("Opening the fixture job…")

/**
 * `/dev/job`: a JobHost with real PDFs, progress, cancel, a one-shot failure
 * and two result files (so Download all ZIP is exercised). Never prerendered,
 * never in the sitemap, and absent from a production build.
 */
export const DevJobPage = Html.component({
  name: "DevJobPage",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    FixtureJobHost(h, {
      props: { slug: "dev-job", favorite: false, staged: [], chain: [] },
      fallback: () => fallback(h),
    }),
})
