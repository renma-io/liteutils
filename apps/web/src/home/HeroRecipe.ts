import { Html } from "effect/ui/html"
import { Icon } from "../Icon.ts"

/**
 * Decorative hero diagram. A 20s loop: first one file runs a three-step recipe
 * and comes out clean, then a stack of 200 runs the same recipe and comes out
 * as one archive. Everything is CSS (see `.hero-recipe` in styles.css), so the
 * prerendered markup is static and there is nothing to hydrate. Reduced-motion
 * visitors get the finished single-file frame. The H1 carries the meaning,
 * which is why the diagram is hidden from assistive technology.
 */
const STEPS = [
  { label: "Unlock PDF", single: "password removed", stack: "200 unlocked" },
  { label: "Compress", single: "4.2 MB → 1.1 MB", stack: "840 → 212 MB" },
  { label: "Rename", single: "{date}-{name}", stack: "200 renamed" },
] as const

export const HeroRecipe = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class("hero-recipe")
    .attr("aria-hidden", "true")
    .attr("data-hero-recipe", "")
    .children(
      h.div
        .class("hero-recipe-head")
        .children(
          h.span.children("recipe · tidy scan"),
          h.span.class("hero-recipe-live").children(h.i.class("hero-recipe-pulse"), "0 uploads"),
        ),
      h.div
        .class("hero-recipe-flow")
        .children(
          h.div
            .class("hero-recipe-rail")
            .children(
              h.div.class("hero-recipe-fill"),
              h.div.class("hero-recipe-dot"),
              h.div
                .class("hero-dots-b")
                .children(h.div.class("hero-recipe-dot"), h.div.class("hero-recipe-dot")),
            ),
          h.div
            .class("hero-slot")
            .children(
              h.div
                .class("hero-chip hero-a")
                .children(
                  Icon(h, "folder", "size-4"),
                  h.span.class("hero-chip-name").children("scan.pdf"),
                  h.span.class("hero-chip-meta").children("4.2 MB · locked"),
                ),
              h.div
                .class("hero-chip hero-chip-stack hero-b")
                .children(
                  Icon(h, "folder", "size-4"),
                  h.span.class("hero-chip-name").children("scan-*.pdf"),
                  h.span.class("hero-chip-meta").children("200 files · 840 MB"),
                ),
            ),
          ...STEPS.map((step, index) =>
            h.div
              .class(`hero-node hero-node-${index + 1}`)
              .children(
                h.span.class("hero-node-index").children(String(index + 1)),
                h.span.class("hero-node-label").children(step.label),
                h.span
                  .class("hero-node-meta hero-pair")
                  .children(
                    h.span.class("hero-a").children(step.single),
                    h.span.class("hero-b").children(step.stack),
                  ),
              ),
          ),
          h.div
            .class("hero-slot hero-slot-out")
            .children(
              h.div
                .class("hero-chip hero-chip-out hero-a")
                .children(
                  Icon(h, "check", "size-4"),
                  h.span.class("hero-chip-name").children("2026-12-09-scan.pdf"),
                  h.span.class("hero-chip-meta").children("1.1 MB"),
                ),
              h.div
                .class("hero-chip hero-chip-out hero-chip-stack hero-b")
                .children(
                  Icon(h, "check", "size-4"),
                  h.span.class("hero-chip-name").children("tidy-scan.zip"),
                  h.span.class("hero-chip-meta").children("200 files · 212 MB"),
                ),
            ),
        ),
      h.p.class("hero-recipe-foot").children("Same recipe for one file or a stack of 200."),
    )
