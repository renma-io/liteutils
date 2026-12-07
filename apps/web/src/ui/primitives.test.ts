// @vitest-environment happy-dom
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html, HtmlServer } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import {
  Badge,
  Button,
  buttonClassName,
  Card,
  cardClassName,
  CopyIconButton,
  EmptyState,
  IconButton,
  iconButtonClassName,
  PageHeader,
  badgeClassName,
} from "./index.ts"

const Message = UiSchema.TaggedEnum({ Pressed: {} })

const Demo = Html.component({
  name: "UiPrimitivesDemo",
  props: Schema.Struct({}),
  model: Schema.Struct({ presses: Schema.Finite }),
  message: Message,
}).make({
  init: () => ({ presses: 0 }),
  update: ($, message) =>
    message._tag === "Pressed" ? $.evolve({ presses: $.model.presses + 1 }) : $.model,
  view: (h, model) =>
    h.div.children(
      PageHeader(h, {
        eyebrow: "Category",
        title: "Images",
        tagline: "The visual desk",
        taglineColor: "#C98262",
        description: "Pictures, screenshots and icons.",
        meta: "12 tools",
        size: "display",
        style: { "--drawer-accent": "#C98262" },
      }),
      Button(h, {
        variant: "primary",
        size: "lg",
        onPress: Message.Pressed(),
      }).children("Run"),
      Button(h, {
        variant: "secondary",
        size: "sm",
        props: { disabled: true },
      }).children("Reset"),
      IconButton(h, {
        label: "Switch theme",
        title: "Switch between light and dark",
        size: "lg",
        onPress: Message.Pressed(),
      }).children("☾"),
      Badge(h, { tone: "success", size: "md", shape: "pill" }).children("Ready"),
      Card(h, { as: "section", variant: "raised", padding: "md" }).children("Card body"),
      EmptyState(h, {
        variant: "dashed",
        title: "Drop files",
        description: "Or choose files from the Desk.",
        icon: "↓",
        actions: h.a
          .class(buttonClassName({ variant: "secondary" }))
          .attr("href", "/desk")
          .children("Open Desk"),
      }),
      h.p.attr("role", "status").children(`presses ${model.presses}`),
    ),
})

const renderDemo = Effect.map(HtmlServer.renderToHtml(Demo, {}), (rendered) => rendered.html)

const CopyDemo = Html.component({
  name: "CopyIconDemo",
  props: Schema.Struct({ copied: Schema.Boolean }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => CopyIconButton(h, { copied: h.props.copied, label: "Copy code" }),
})

const PageStateDemo = Html.component({
  name: "PageStateDemo",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.div.children(
      PageHeader(h, {
        title: "Compound Interest",
        actions: h.a.attr("href", "/privacy").children("Privacy"),
      }),
      EmptyState(h, {
        variant: "page",
        title: "Not found",
        description: "Try another route.",
        actions: h.a.attr("href", "/").children("Home"),
      }),
    ),
})

describe("UI primitives", () => {
  it.effect("renders named, token-based markup", () =>
    Effect.gen(function* () {
      const html = yield* renderDemo

      assert.isTrue(html.includes("<header"))
      assert.isTrue(
        html.includes(
          '<h1 class="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Images</h1>',
        ),
      )
      assert.isTrue(html.includes("--drawer-accent:#C98262"))
      assert.isTrue(html.includes("Pictures, screenshots and icons."))
      assert.isTrue(html.includes("12 tools"))

      assert.isTrue(html.includes('aria-label="Switch theme"'))
      assert.isTrue(html.includes('title="Switch between light and dark"'))
      assert.isTrue(html.includes("icon-btn-lg"))
      assert.isTrue(html.includes("disabled"))
      assert.isTrue(html.includes("data-disabled"))
      assert.isTrue(html.includes("badge-pill"))
      assert.isTrue(html.includes("badge-success"))
      assert.isTrue(html.includes("<section"))
      assert.isTrue(html.includes("Card body"))
      assert.isTrue(html.includes("Drop files"))
      assert.isTrue(html.includes('href="/desk"'))
    }),
  )

  it.effect("presses a wrapped button and exposes the icon button's name", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Demo, {})

      scene
        .expect(HtmlLocator.role("button", { name: "Run" }))
        .toHaveAttribute("class", /btn-primary/)
        .click(HtmlLocator.role("button", { name: "Run" }))
        .expect(HtmlLocator.role("status"))
        .toHaveText("presses 1")
        .expect(HtmlLocator.role("button", { name: "Switch theme" }))
        .toHaveAttribute("aria-label", "Switch theme")
    }),
  )

  it.effect("draws the copy action as a clipboard icon that becomes a check", () =>
    Effect.gen(function* () {
      const ready = yield* HtmlServer.renderToHtml(CopyDemo, { copied: false })
      assert.isTrue(ready.html.includes('aria-label="Copy code"'))
      assert.isTrue(ready.html.includes('title="Copy"'))
      assert.isTrue(ready.html.includes('<path d="M8 8h12v12H8z"'))
      assert.isFalse(ready.html.includes(">Copy<"))

      const copied = yield* HtmlServer.renderToHtml(CopyDemo, { copied: true })
      assert.isTrue(copied.html.includes('aria-label="Copied"'))
      assert.isTrue(copied.html.includes('title="Copied"'))
      assert.isTrue(copied.html.includes('<path d="m5 13 4 4L19 7"'))
    }),
  )

  it.effect("keeps an action beside a page header and gives a page state an h1", () =>
    Effect.gen(function* () {
      const rendered = yield* HtmlServer.renderToHtml(PageStateDemo, {})
      const html = rendered.html

      assert.isTrue(html.includes('class="shrink-0"'))
      assert.isTrue(html.indexOf("Privacy") > html.indexOf("</h1>"))
      assert.isTrue(
        html.includes(
          '<h1 class="text-3xl font-semibold tracking-tight text-ink sm:text-5xl">Not found</h1>',
        ),
      )
      assert.isTrue(html.includes("Try another route."))
      assert.isTrue(html.includes('href="/"'))
    }),
  )

  it("composes variant classes without dropping the shared base", () => {
    const primary = buttonClassName({ variant: "primary", size: "lg" })
    assert.isTrue(primary.includes("btn-primary"))
    assert.isTrue(primary.includes("btn-lg"))
    assert.isFalse(primary.includes("border-hairline"))

    const compact = buttonClassName({ shape: "compact", block: true })
    assert.isTrue(compact.includes("btn-compact"))
    assert.isTrue(compact.includes("w-full"))
    assert.isTrue(iconButtonClassName({ size: "lg" }).includes("icon-btn-lg"))
    assert.isTrue(badgeClassName({ tone: "danger", shape: "pill" }).includes("badge-pill"))
    assert.isTrue(cardClassName({ variant: "interactive" }).includes("card-interactive"))
  })

  it.effect("keeps an unnamed icon button out of the page", () =>
    Effect.gen(function* () {
      const UnnamedIcon = Html.component({
        name: "UnnamedIcon",
        props: Schema.Struct({}),
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: ($) => $.model,
        view: (h) => IconButton(h, { label: " " }).children("☾"),
      })

      const rendered = yield* HtmlServer.renderToHtml(UnnamedIcon, {})
      assert.isTrue(rendered.failures.length > 0)
    }),
  )
})
