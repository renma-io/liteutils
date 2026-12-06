// @vitest-environment happy-dom
// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { describe, expect, it } from "vitest"
import { it as effectIt } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlServer } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import {
  B,
  F,
  defineCompute,
  defineMeta,
  type ComputeDefinition,
  type Fields,
} from "@liteutils/toolkit"
import { PrerenderStatic } from "@liteutils/services"
import { CopyText } from "../commands/CopyText.ts"
import { DeskSave } from "../commands/Desk.ts"
import { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { HistoryRecordTool } from "../commands/History.ts"
import { StageFiles } from "../commands/StageFiles.ts"
import { pipelineActivationCount, resetPipelineActivations } from "../layers/pipelineAudit.ts"
import { AppRoute } from "../routes.ts"
import compound from "@liteutils/tools/compound-interest"
import { makeComputeHost } from "./ComputeHost.ts"

const RouterLive = Router.memory({
  routes: AppRoute,
  url: "/tools/compound-interest",
})

const Live = Layer.mergeAll(
  CopyText.layer,
  DeskSave.layer,
  DownloadSvgPng.layer,
  HistoryRecordTool.layer,
  StageFiles.layer,
  RouterLive,
).pipe(Layer.provideMerge(PrerenderStatic))

const renderHost = <F extends Fields>(
  definition: ComputeDefinition<F>,
  slug: string,
): Promise<string> =>
  Effect.runPromise(
    Effect.map(
      HtmlServer.renderToHtml(makeComputeHost(definition, slug), {}),
      (page) => page.html,
    ).pipe(Effect.provide(Live)),
  )

const preset = (slug: string) => ({
  slug,
  name: "Test tool",
  description: "A deterministic fixture for the compute host tests.",
  category: "utilities" as const,
  keywords: ["fixture"],
  copy: { faq: [{ q: "What is this?", a: "A test fixture." }] },
})

const layoutDefinition = (layout: "split-text" | "hero", slug: string) => {
  const meta = defineMeta({
    id: slug,
    kind: "compute",
    layout,
    icon: "type",
    fields: {
      note: F.text("Text", "hello", { primary: true }),
      tone: F.choice("Tone", "plain", [
        ["plain", "Plain"],
        ["loud", "Loud"],
      ]),
    },
    presets: [preset(slug)],
  })
  return defineCompute(meta, {
    compute: (values) => ({ blocks: [B.text(values.note)] }),
  })
}

describe("ComputeHost server render", () => {
  it("prerenders the default result for a deterministic tool", async () => {
    const html = await renderHost(compound, "compound-interest")

    expect(html).toContain("Balance after 20 years")
    expect(html).toContain("$144,572.72")
    expect(html).toContain("data-compute-result")
    expect(html).not.toContain("data-compute-skeleton")
    expect(html).toContain("Copy")
    expect(html).toContain("Save to Desk")
    expect(html).toContain("Updated")
    expect(html).toContain("Runs in this browser · nothing uploaded")
  })

  it("hides locked fields and computes with their fixed values", async () => {
    const meta = defineMeta({
      id: "locked-fixture",
      kind: "compute",
      icon: "lock",
      fields: {
        visible: F.text("Visible label", "shown"),
        secret: F.number("Secret label", 3),
      },
      presets: [{ ...preset("locked-fixture"), locked: { secret: 3 } }],
    })
    const definition = defineCompute(meta, {
      compute: (values) => ({
        blocks: [B.text(`${values.visible}:${values.secret}`)],
      }),
    })

    const html = await renderHost(definition, "locked-fixture")

    expect(html).toContain("Visible label")
    expect(html).not.toContain("Secret label")
    expect(html).toContain("shown:3")
  })

  it("skips the result during prerender when the tool is nondeterministic", async () => {
    let computeCalls = 0
    const meta = defineMeta({
      id: "random-fixture",
      kind: "compute",
      icon: "dice",
      nondeterministic: true,
      fields: { length: F.number("Length", 12, { min: 1 }) },
      presets: [preset("random-fixture")],
    })
    const definition = defineCompute(meta, {
      compute: () => {
        computeCalls += 1
        return { blocks: [B.text("generated-secret-value", { mono: true })] }
      },
    })

    const html = await renderHost(definition, "random-fixture")

    expect(html).toContain("data-compute-skeleton")
    expect(html).not.toContain("generated-secret-value")
    expect(computeCalls).toBe(0)
  })

  effectIt.effect("computes a nondeterministic tool after the client mount", () =>
    Effect.gen(function* () {
      let computeCalls = 0
      const meta = defineMeta({
        id: "random-live-fixture",
        kind: "compute",
        icon: "dice",
        nondeterministic: true,
        fields: { length: F.number("Length", 12, { min: 1 }) },
        presets: [preset("random-live-fixture")],
      })
      const definition = defineCompute(meta, {
        compute: () => {
          computeCalls += 1
          return { blocks: [B.text("generated-live-value", { mono: true })] }
        },
      })

      const play = yield* HtmlPlay.make(makeComputeHost(definition, "random-live-fixture"), {})
      yield* play.expect(Locator.text("generated-live-value")).toExist()

      expect(computeCalls).toBe(1)
    }).pipe(Effect.provide(Layer.mergeAll(Live, TestHost.layer())), Effect.scoped),
  )

  it("supports the split-text and hero layouts", async () => {
    const split = await renderHost(layoutDefinition("split-text", "split-fixture"), "split-fixture")
    expect(split).toContain("Options")
    expect(split).toContain("Text")
    expect(split).toContain("hello")

    const hero = await renderHost(layoutDefinition("hero", "hero-fixture"), "hero-fixture")
    expect(hero).toContain("Inputs")
    expect(hero).toContain("hello")
  })

  it("renders the Copy, custom action and Save to Desk row", async () => {
    const meta = defineMeta({
      id: "actions-fixture",
      kind: "compute",
      icon: "receipt",
      fields: { amount: F.number("Amount", 4) },
      presets: [preset("actions-fixture")],
    })
    const definition = defineCompute(meta, {
      compute: () => ({ primaryText: "four", blocks: [B.text("four")] }),
      actions: {
        report: {
          label: "Download report",
          run: async () => B.file("report.txt", "text/plain", new Blob(["four"])),
        },
      },
    })

    const html = await renderHost(definition, "actions-fixture")

    expect(html).toContain("Copy")
    expect(html).toContain("Download report")
    expect(html).toContain("Save to Desk")
  })

  it("does not build the legacy pipeline actor", async () => {
    resetPipelineActivations()
    await renderHost(compound, "compound-interest")
    expect(pipelineActivationCount()).toBe(0)
  })
})
