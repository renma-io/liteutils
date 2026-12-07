import { Effect, Schema } from "effect"
import { Command, UiSchema } from "effect/ui"
import { Html, HtmlKeyboard } from "effect/ui/html"
import { categoryHref, getCategory, toolHref } from "@liteutils/tools-catalog"
import { RecipeSearchEntry } from "../recipes/types.ts"
import { rankTools } from "./data.ts"
import {
  PALETTE_CLOSE_EVENT,
  PALETTE_QUERY_EVENT,
  PALETTE_SUBMIT_EVENT,
  type PaletteTarget,
} from "./paletteEvents.ts"
import { rankCategories, rankRecipes } from "./ranking.ts"

const RecipeRows = Schema.Array(RecipeSearchEntry)

/**
 * The Enter target. The palette owns the lazy keyword index, so it picks the
 * first ranked result here and the shell only turns the descriptor into a
 * route. Recipe rows arrive from the App model.
 */
const targetOf = (
  query: string,
  recipes: ReadonlyArray<RecipeSearchEntry>,
): PaletteTarget | undefined => {
  const tool = rankTools(query, 1)[0]
  if (tool !== undefined) return { kind: "tool", slug: tool.slug }
  const recipe = rankRecipes(query, recipes, 1)[0]
  if (recipe !== undefined) {
    return { kind: "recipe", id: recipe.id, builtin: recipe.builtin }
  }
  const category = rankCategories(query, 1)[0]
  return category === undefined ? undefined : { kind: "category", id: category.id }
}

const Message = UiSchema.TaggedEnum({
  Query: { value: Schema.String },
  Close: {},
  Submit: {},
  Done: {},
})

/**
 * This chunk is loaded the first time ⌘K opens. The query, open state and
 * Enter routing stay in the App model; the palette tells it what happened with
 * small document events so the shell keeps its authoritative route choice.
 */
const Dispatch = Command.make(
  "SearchPaletteDispatch",
  { args: { event: Schema.String, detail: Schema.Unknown } },
  ({ event, detail }) =>
    Effect.sync(() => {
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent(event, { detail }))
      }
      return Message.Done()
    }),
)

const SearchPaletteView = Html.component({
  name: "SearchPalette",
  props: Schema.Struct({
    open: Schema.Boolean,
    query: Schema.String,
    recipes: RecipeRows,
  }),
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: ($, message) => {
    switch (message._tag) {
      case "Query":
        return $.run(Dispatch.make({ event: PALETTE_QUERY_EVENT, detail: message.value }))
      case "Close":
        return $.run(Dispatch.make({ event: PALETTE_CLOSE_EVENT, detail: null }))
      case "Submit": {
        const target = targetOf($.props.query, $.props.recipes)
        return target === undefined
          ? $.model
          : $.run(Dispatch.make({ event: PALETTE_SUBMIT_EVENT, detail: target }))
      }
      case "Done":
        return $.model
      default:
        return $.model
    }
  },
  view: (h) => {
    const props = h.props
    const tools = props.open ? rankTools(props.query, 12) : []
    const recipes = props.open ? rankRecipes(props.query, props.recipes, 5) : []
    const categories = props.open ? rankCategories(props.query, 4) : []
    const empty =
      props.open && tools.length === 0 && recipes.length === 0 && categories.length === 0

    return h.dialog
      .class(
        Html.classNames(
          "command-palette m-auto w-[min(680px,calc(100vw-2rem))] rounded-[var(--radius-card)]",
          "border border-hairline-2 bg-canvas p-0 text-ink shadow-pop",
          "backdrop:bg-ink/35 backdrop:backdrop-blur-sm",
        ),
      )
      .modal(props.open)
      .on("cancel", Message.Close())
      .attr("aria-label", "Search tools, recipes and categories")
      .children(
        h.div.class("p-2.5").children(
          h.div.class("flex items-center gap-2 border-b border-hairline p-1").children(
            h.span.class("font-mono text-ink-3").children("⌘"),
            h.input
              .class(
                "min-h-11 flex-1 border-0 bg-transparent text-base font-medium text-ink outline-none placeholder:text-ink-4",
              )
              .attr("type", "search")
              .attr("role", "searchbox")
              .attr("aria-label", "Search tools and recipes")
              .attr("placeholder", "Search PDF, image, JSON, recipes…")
              .attr("autofocus", "")
              .value(props.query)
              .on("input", ({ value }) => Message.Query({ value }))
              .on(
                "keydown",
                HtmlKeyboard.shortcuts([
                  { key: "Enter", message: Message.Submit(), whileTyping: true },
                ]),
                { preventDefault: true },
              ),
            h.button
              .class(
                "min-h-8 rounded-md border border-hairline bg-card-2 px-2 font-mono text-xs text-ink-3 transition-colors hover:bg-surface",
              )
              .attr("type", "button")
              .attr("aria-label", "Close search")
              .on("click", Message.Close())
              .children("Esc"),
          ),
          h.div.class("my-1.5 flex max-h-[min(58vh,460px)] flex-col overflow-auto").children(
            tools.length === 0
              ? null
              : h.div.class("flex flex-col").children(
                  h.p
                    .class(
                      "m-0 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                    )
                    .children("Tools"),
                  h.ul.class("m-0 list-none p-0").children(
                    ...tools.map((tool, index) =>
                      h.li.key(tool.slug).children(
                        h.a
                          .class(
                            "grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-md px-2.5 py-2 text-ink no-underline hover:bg-card-2",
                          )
                          .attr("href", toolHref(tool.slug))
                          .attr("data-first-result", index === 0 ? "" : undefined)
                          .on("click", Message.Close())
                          .children(
                            h.span.class("font-semibold").children(tool.name),
                            h.span
                              .class("font-mono text-[10px] uppercase text-ink-3")
                              .children(getCategory(tool.category)?.name ?? tool.category),
                            h.span
                              .class("col-span-full text-xs text-ink-3")
                              .children(tool.description),
                          ),
                      ),
                    ),
                  ),
                ),
            recipes.length === 0
              ? null
              : h.div
                  .class("mt-1 flex flex-col border-t border-hairline pt-1")
                  .children(
                    h.p
                      .class(
                        "m-0 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                      )
                      .children("Recipes"),
                    ...recipes.map((recipe) =>
                      h.a
                        .key(recipe.id)
                        .class(
                          "flex justify-between rounded-md px-2.5 py-2 text-ink no-underline hover:bg-card-2",
                        )
                        .attr("href", recipe.href)
                        .on("click", Message.Close())
                        .children(recipe.name),
                    ),
                  ),
            categories.length === 0
              ? null
              : h.div
                  .class("mt-1 flex flex-col border-t border-hairline pt-1")
                  .children(
                    h.p
                      .class(
                        "m-0 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3",
                      )
                      .children("Categories"),
                    h.ul
                      .class("m-0 list-none p-0")
                      .children(
                        ...categories.map((category) =>
                          h.li
                            .key(category.id)
                            .children(
                              h.a
                                .class(
                                  "flex min-h-9 items-center justify-between gap-3 rounded-md px-2.5 text-sm font-medium text-ink-2 no-underline hover:bg-card-2 hover:text-ink",
                                )
                                .attr("href", categoryHref(category.id))
                                .on("click", Message.Close())
                                .children(
                                  h.span.children(category.name),
                                  h.span
                                    .class("font-mono text-[10px] text-ink-3")
                                    .children(category.tagline),
                                ),
                            ),
                        ),
                      ),
                  ),
          ),
          empty
            ? h.p
                .class("mx-1.5 my-1 font-mono text-xs text-ink-3")
                .children("No tool, recipe or category matches that search yet.")
            : h.p
                .class("mx-1.5 my-1 font-mono text-xs text-ink-3")
                .children("Enter opens the first result · Esc closes"),
        ),
      )
  },
})

export const SearchPalette = SearchPaletteView
