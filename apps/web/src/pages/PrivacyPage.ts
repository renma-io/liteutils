import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { TOOL_INDEX } from "@liteutils/tools-catalog"
import { PrivacyStamp } from "../shell/PrivacyStamp.ts"
import { Card, PageHeader } from "../ui/index.ts"

const proofPoints = [
  {
    title: "The page is the program",
    body: `All ${TOOL_INDEX.length} tool pages ship their code with the site. Opening a tool never asks a server to do the work, because there is no work endpoint to call.`,
  },
  {
    title: "The network rule says no",
    body: "Every exported page carries a Content-Security-Policy with connect-src 'self'. A script can read this site's own assets, but a request to any other origin is blocked before it leaves the tab.",
  },
  {
    title: "Offline is the normal case",
    body: "The shell, the category pages and every tool you have opened are precached. Turn the network off and the desk keeps working; the offline test in CI proves it on every build.",
  },
  {
    title: "The Desk is yours",
    body: "Files you save to the Desk live in this browser's IndexedDB, with an OPFS mirror. They are not synced anywhere. Clearing site data removes them, and the Desk page can clear them for you.",
  },
] as const

const PrivacyPageView = <Msg>(h: Html.H<Msg>) =>
  h.div.class("page privacy-page").children(
    PageHeader(h, {
      eyebrow: "Privacy",
      title: "Private by construction, not by promise.",
      tagline: "0 uploads · 0 analytics · 0 third-party fonts",
      description:
        "Liteutils is a static site with a strict local-only network rule. The tools, the Desk and the offline shell are designed so a file has nowhere to go except your device.",
      meta: "The proof below is enforced by the production build and tested on every platform.",
      size: "display",
      actions: PrivacyStamp(h, {
        detail:
          "connect-src 'self' for same-origin assets only. No uploads, no analytics, no third-party fonts. Every tool chunk runs in this tab, and the shell can be served from the offline cache.",
      }),
    }),
    h.section
      .class("grid gap-3 py-8 sm:grid-cols-2")
      .children(
        ...proofPoints.map((point) =>
          Card(h, { as: "section", padding: "lg", className: "flex flex-col gap-2" }).children(
            h.h2.class("m-0 text-lg font-semibold tracking-tight text-ink").children(point.title),
            h.p.class("m-0 text-sm leading-relaxed text-ink-2").children(point.body),
          ),
        ),
      ),
    Card(h, {
      as: "section",
      variant: "muted",
      padding: "lg",
      className: "flex flex-col gap-3",
    }).children(
      h.h2
        .class("m-0 text-lg font-semibold tracking-tight text-ink")
        .children("What leaves this browser?"),
      h.p
        .class("m-0 text-sm leading-relaxed text-ink-2")
        .children(
          "Nothing about your files, your field values or your results. The page may request its own static assets from the same origin, and the service worker only caches those assets. There are no analytics, no remote fonts and no CDN.",
        ),
      h.pre
        .class(
          "m-0 overflow-x-auto rounded-[var(--radius-field)] border border-hairline bg-card p-3 font-mono text-xs text-ink-2",
        )
        .children(
          "connect-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:",
        ),
      h.p
        .class("m-0 text-sm leading-relaxed text-ink-3")
        .children(
          "Stack inputs are deleted as each item settles. Stack outputs and Desk files stay on this device until you remove them, and stack results are retained for seven days unless you clear them sooner.",
        ),
    ),
  )

/** `/privacy`: the full proof, with no privacy copy repeated on tool pages. */
export const PrivacyPage = Html.component({
  name: "PrivacyPage",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: PrivacyPageView,
})
