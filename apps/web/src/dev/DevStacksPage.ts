import { Command, Component, Router, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { getTool } from "@liteutils/tools-catalog"
import type { RecipeStep } from "@liteutils/flow"
import {
  SeedResult,
  StackSeedCreate,
} from "../commands/StackSeed.ts"
import { AppRoute } from "../routes.ts"
import { Button, PageHeader } from "../ui/index.ts"

const Scenario = Schema.Literals([
  "six",
  "twenty",
  "many",
  "corrupt",
  "interrupted",
  "paused",
  "blocked",
])
type Scenario = typeof Scenario.Type

const Model = Schema.Struct({
  busy: Schema.Boolean,
  result: Schema.NullOr(SeedResult),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Seed: { scenario: Scenario },
  Created: { result: SeedResult },
  OpenInbox: {},
  OpenDetail: {},
})
type Message = typeof Message.Type

const valuesFor = (slug: string): Readonly<Record<string, unknown>> => {
  const tool = getTool(slug)
  return Object.fromEntries(
    (tool?.fields ?? [])
      .filter((field) => field.defaultValue !== undefined)
      .map((field) => [field.id, field.defaultValue]),
  )
}

const stepFor = (slug: string, mode?: "each" | "all"): RecipeStep => {
  const tool = getTool(slug)
  return {
    id: crypto.randomUUID(),
    tool: slug,
    impl: tool?.impl ?? slug,
    v: 1,
    values: valuesFor(slug),
    ...(mode === undefined ? {} : { mode }),
  }
}

const toolSource = (slug: string) => ({
  type: "tool" as const,
  step: stepFor(slug),
})

const recipeSource = (
  name: string,
  slugs: ReadonlyArray<string>,
  lastMode: "each" | "all" = "all",
) => ({
  type: "recipe" as const,
  recipe: {
    schema: 2 as const,
    id: crypto.randomUUID(),
    name,
    steps: slugs.map((slug, index) =>
      stepFor(slug, index === slugs.length - 1 ? lastMode : "each"),
    ),
    output: { naming: "{name}.{ext}", deliver: "auto" as const },
    origin: "user" as const,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
})

const svgFile = (name: string, color: string, width: number, height: number): File =>
  new File(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/><circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#fff8"/></svg>`,
    ],
    name,
    { type: "image/svg+xml" },
  )

const images = (count: number, width = 1000, height = 700): ReadonlyArray<{
  readonly id: string
  readonly path: string
  readonly file: File
}> =>
  Array.from({ length: count }, (_, index) => {
    const name = `sample-${String(index + 1).padStart(2, "0")}.svg`
    return {
      id: `dev-${crypto.randomUUID()}`,
      path: name,
      file: svgFile(name, ["#E4572E", "#2A9D8F", "#264653", "#F4A261"][index % 4] ?? "#E4572E", width, height),
    }
  })

const corruptPair = (): ReadonlyArray<{
  readonly id: string
  readonly path: string
  readonly file: File
}> => [
  { id: `dev-${crypto.randomUUID()}`, path: "good-image.svg", file: svgFile("good-image.svg", "#2A9D8F", 900, 600) },
  {
    id: `dev-${crypto.randomUUID()}`,
    path: "broken-image.png",
    file: new File(["this is not really a PNG, just a text file pretending"], "broken-image.png", {
      type: "image/png",
    }),
  },
]

const inputFor = (scenario: Scenario) => {
  switch (scenario) {
    case "six":
      return {
        name: "Compress Image · 6 files",
        source: toolSource("image-compress"),
        items: images(6),
      }
    case "twenty":
      return {
        name: "Compress Image · 20 files",
        source: toolSource("image-compress"),
        items: images(20, 1200, 900),
      }
    case "many":
      return {
        name: "Compress Image · 60 files",
        source: toolSource("image-compress"),
        items: images(60, 1200, 900),
      }
    case "corrupt":
      return {
        name: "Resize Image · 2 files",
        source: recipeSource("Resize Image", ["image-resize"], "each"),
        items: corruptPair(),
      }
    case "interrupted":
      return {
        name: "Interrupt Image · 6 files",
        source: toolSource("image-compress"),
        items: images(6),
      }
    case "paused":
      return {
        name: "Paused Image · 6 files",
        source: toolSource("image-compress"),
        items: images(6),
      }
    case "blocked":
      return {
        name: "Portfolio PDF · 2 files",
        source: recipeSource("Portfolio PDF", ["image-resize", "images-to-pdf"]),
        items: corruptPair(),
      }
  }
}

const scenarioLabel: Readonly<Record<Scenario, string>> = {
  six: "Six images",
  twenty: "Twenty images",
  many: "Sixty images",
  corrupt: "One corrupt file",
  interrupted: "Interrupted stack",
  paused: "Paused stack",
  blocked: "Blocked fan-in",
}

export const DevStacksPageView = Html.component({
  name: "DevStacksPage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: () => ({ busy: false, result: null }),
  update: ($, message) => {
    switch (message._tag) {
      case "Seed": {
        const scenario = message.scenario
        const input = inputFor(scenario)
        return $.set({ ...$.model, busy: true, result: null }).run(
          StackSeedCreate.make({
            input: {
              ...input,
              delivery: { naming: "{name}.{ext}", deliver: "zip" },
              fanIn: "stop",
              storage: "files",
            },
            ...(scenario === "interrupted" ? { interrupt: true } : {}),
            ...(scenario === "paused" ? { paused: true } : {}),
          }).pipe(Command.map((result) => Message.Created({ result }))),
        )
      }
      case "Created":
        return { ...$.model, busy: false, result: message.result }
      case "OpenInbox":
        return $.run(Router.Push.make({ route: AppRoute.Stacks() }).pipe(Command.asNoop))
      case "OpenDetail":
        return $.model.result?.id === null || $.model.result?.id === undefined
          ? $.model
          : $.run(
              Router.Push.make({
                route: AppRoute.StackDetail({ params: { id: $.model.result.id } }),
              }).pipe(Command.asNoop),
            )
      default:
        return $.model
    }
  },
  view: (h, model) =>
    h.div.class("page").children(
      PageHeader(h, {
        eyebrow: "Development only",
        title: "Stack fixtures",
        description:
          "Each button creates a real persisted stack through the public Create command and the queue. These pages are absent from the production build.",
      }),
      h.div.class("mt-5 flex flex-wrap gap-2").children(
        ...(Object.keys(scenarioLabel) as ReadonlyArray<Scenario>).map((scenario) =>
          Button(h, {
            variant: "secondary",
            size: "md",
            props: { disabled: model.busy },
            onPress: Message.Seed({ scenario }),
          })
            .attr("data-testid", `seed-${scenario}`)
            .children(scenarioLabel[scenario]),
        ),
      ),
      model.result === null
        ? null
        : h.div
            .class("mt-5 grid gap-2 rounded-[var(--radius-field)] border border-hairline bg-card-2 p-3")
            .attr("data-testid", "seed-result")
            .children(
              h.p.class("m-0 text-sm text-ink-2").children(model.result.message),
              model.result.id === null
                ? null
                : h.p
                    .class("m-0 font-mono text-xs text-ink-3")
                    .attr("data-testid", "seed-id")
                    .children(model.result.id),
              model.result.id === null
                ? null
                : h.div.class("flex flex-wrap gap-2").children(
                    Button(h, { variant: "primary", size: "sm", onPress: Message.OpenDetail() }).children(
                      "Open detail",
                    ),
                    Button(h, { variant: "secondary", size: "sm", onPress: Message.OpenInbox() }).children(
                      "Open inbox",
                    ),
                  ),
            ),
    ),
})

export const DevStacksPage = Component.provide(DevStacksPageView, [StackSeedCreate.layer])
