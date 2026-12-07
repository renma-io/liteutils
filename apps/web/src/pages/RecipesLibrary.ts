import { Effect, Schema, Stream } from "effect"
import { Command, Router, Subscription, UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { Html, HtmlFiles } from "effect/ui/html"
import { CATEGORIES } from "@liteutils/tools-catalog"
import { ICON_NAMES, type IconName } from "@liteutils/toolkit"
import { AppRoute } from "../routes.ts"
import { Icon } from "../Icon.ts"
import { readRecipeFavorites, toggleRecipeFavorite } from "../recipes/favorites.ts"
import { matchesLibraryFilter, type LibraryFilter } from "../recipes/filter.ts"
import { customizeBuiltin } from "../recipes/customize.ts"
import { importRecipeValue, loadLibrary, LibraryCard } from "../recipes/library.ts"
import {
  Button,
  EmptyState,
  IconButton,
  PageHeader,
  buttonClassName,
  cardClassName,
} from "../ui/index.ts"

const Model = Schema.Struct({
  ready: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  yours: Schema.Array(LibraryCard),
  builtins: Schema.Array(LibraryCard),
  favorites: Schema.Array(Schema.String),
  query: Schema.String,
  category: Schema.String,
  favoritesOnly: Schema.Boolean,
  importValue: Schema.String,
  importing: Schema.Boolean,
  notice: Schema.NullOr(Schema.String),
  noticeTone: Schema.Literals(["info", "error"]),
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Mounted: {},
  Loaded: {
    yours: Schema.Array(LibraryCard),
    builtins: Schema.Array(LibraryCard),
    favorites: Schema.Array(Schema.String),
  },
  LoadFailed: { message: Schema.String },
  QueryChanged: { query: Schema.String },
  CategoryChanged: { category: Schema.String },
  FavoritesToggled: {},
  FavoriteToggled: { id: Schema.String, favorite: Schema.Boolean },
  ImportValueChanged: { value: Schema.String },
  ImportFilePicked: { file: Schema.instanceOf(File) },
  ImportRequested: {},
  Imported: { id: Schema.String, name: Schema.String },
  ImportFailed: { message: Schema.String },
  RunRecipe: { id: Schema.String, builtin: Schema.Boolean },
  EditRecipe: { id: Schema.String },
  CustomizeRecipe: { slug: Schema.String },
  Customized: { id: Schema.String, name: Schema.String },
  CustomizeFailed: { message: Schema.String },
  ClearFilters: {},
  NoticeDismissed: {},
})
type Message = typeof Message.Type

const Load = Command.make("RecipesLibraryLoad", { args: {} }, () =>
  Effect.tryPromise({
    try: () => loadLibrary(),
    catch: (error) =>
      error instanceof Error ? error.message : "The recipe library could not be read.",
  }).pipe(
    Effect.match({
      onFailure: (message) => Message.LoadFailed({ message }),
      onSuccess: (library) =>
        Message.Loaded({
          yours: [...library.yours],
          builtins: [...library.builtins],
          favorites: [...readRecipeFavorites()],
        }),
    }),
  ),
)

const Import = Command.make(
  "RecipesLibraryImport",
  { args: { value: Schema.String } },
  ({ value }) =>
    Effect.tryPromise({
      try: () => importRecipeValue(value),
      catch: (error) =>
        error instanceof Error ? error.message : "That recipe could not be imported.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.ImportFailed({ message }),
        onSuccess: (recipe) => Message.Imported({ id: recipe.id, name: recipe.name }),
      }),
    ),
)

const Customize = Command.make(
  "RecipesLibraryCustomize",
  { args: { slug: Schema.String } },
  ({ slug }) =>
    Effect.tryPromise({
      try: () => customizeBuiltin(slug),
      catch: (error) =>
        error instanceof Error ? error.message : "The built-in recipe could not be copied.",
    }).pipe(
      Effect.match({
        onFailure: (message) => Message.CustomizeFailed({ message }),
        onSuccess: (recipe) => Message.Customized({ id: recipe.id, name: recipe.name }),
      }),
    ),
)

const ImportFile = Command.make(
  "RecipesLibraryImportFile",
  { args: { file: Schema.instanceOf(File) } },
  ({ file }) =>
    HtmlFiles.readAsText(file).pipe(
      Effect.mapError(() => "That file could not be read as text."),
      Effect.flatMap((value) =>
        Effect.tryPromise({
          try: () => importRecipeValue(value),
          catch: (error) =>
            error instanceof Error ? error.message : "That recipe could not be imported.",
        }),
      ),
      Effect.match({
        onFailure: (message) => Message.ImportFailed({ message }),
        onSuccess: (recipe) => Message.Imported({ id: recipe.id, name: recipe.name }),
      }),
    ),
)

const relativeTime = (value: number): string => {
  const minutes = Math.max(0, Math.floor((Date.now() - value) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? "yesterday" : `${days}d ago`
}

const categoryName = (id: string): string =>
  CATEGORIES.find((category) => category.id === id)?.name ?? id

const iconName = (value: string | undefined): IconName =>
  ICON_NAMES.find((name) => name === value) ?? "file"

const cardCategories = (cards: ReadonlyArray<LibraryCard>): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const categories: Array<string> = []
  for (const card of cards) {
    for (const category of card.categories) {
      if (seen.has(category)) continue
      seen.add(category)
      categories.push(category)
    }
  }
  return categories
}

const filterOf = (model: Model): LibraryFilter => ({
  query: model.query,
  category: model.category,
  favoritesOnly: model.favoritesOnly,
})

const RecipeCard = (h: Html.H<Message>, card: LibraryCard, favorite: boolean) =>
  h.article
    .key(card.id)
    .class(cardClassName({ padding: "sm", className: "flex min-w-0 flex-col gap-3" }))
    .attr("data-testid", "recipe-card")
    .attr("data-recipe-id", card.id)
    .attr("data-recipe-builtin", card.builtin ? "true" : "false")
    .children(
      h.div.class("flex items-start gap-3").children(
        h.span
          .class(
            "grid size-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-hairline bg-surface text-ink-2",
          )
          .attr("aria-hidden", "true")
          .children(Icon(h, iconName(card.stepIcons[0]), "size-5")),
        h.div.class("min-w-0 flex-1").children(
          h.a
            .class(
              "block truncate text-sm font-semibold text-ink no-underline hover:text-accent hover:underline",
            )
            .attr("href", card.href)
            .attr("data-testid", "recipe-card-link")
            .children(card.name),
          h.p
            .class("m-0 mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-3")
            .children(card.description),
          h.p
            .class(
              "m-0 mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-3",
            )
            .children(
              ...card.stepIcons.slice(0, 5).map((icon, index) =>
                h.span
                  .key(`${card.id}-icon-${index}`)
                  .class(
                    "grid size-5 place-items-center rounded border border-hairline bg-card-2 text-ink-2",
                  )
                  .attr("aria-hidden", "true")
                  .children(Icon(h, iconName(icon), "size-3")),
              ),
              h.span.class("ml-1 truncate text-ink-4").children(card.stepNames.join(" › ")),
            ),
        ),
        card.builtin
          ? h.span
              .class(
                "rounded-full border border-hairline bg-card-2 px-2 py-0.5 font-mono text-[10px] text-ink-3",
              )
              .children("Built-in")
          : IconButton(h, {
              label: `${favorite ? "Unfavorite" : "Favorite"} ${card.name}`,
              size: "lg",
              variant: "quiet",
            })
              .attr("data-testid", "recipe-card-favorite")
              .attr("aria-pressed", favorite ? "true" : "false")
              .on("click", () => Message.FavoriteToggled({ id: card.id, favorite: !favorite }))
              .children(Icon(h, "star")),
      ),
      h.div
        .class("flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2")
        .children(
          h.p
            .class("m-0 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-4")
            .children(
              card.lastRun === null ? "Never run" : `Last run ${relativeTime(card.lastRun)}`,
            ),
          h.div.class("flex flex-wrap items-center gap-1.5").children(
            card.builtin
              ? Button(h, {
                  variant: "secondary",
                  size: "sm",
                  shape: "compact",
                  onPress: Message.CustomizeRecipe({ slug: card.id }),
                })
                  .attr("data-testid", "recipe-card-customize")
                  .children("Customize")
              : Button(h, {
                  variant: "secondary",
                  size: "sm",
                  shape: "compact",
                  onPress: Message.EditRecipe({ id: card.id }),
                })
                  .attr("data-testid", "recipe-card-edit")
                  .children("Edit"),
            Button(h, {
              variant: card.builtin ? "secondary" : "primary",
              size: "sm",
              shape: "compact",
              onPress: Message.RunRecipe({ id: card.id, builtin: card.builtin }),
            })
              .attr("data-testid", "recipe-card-run")
              .children("Run"),
          ),
        ),
    )

const filterChip = (
  h: Html.H<Message>,
  value: string,
  label: string,
  active: boolean,
  onPress: Message,
  count?: number,
) =>
  h.button
    .key(value)
    .class(
      Html.classNames(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
        active
          ? "border-accent/40 bg-accent-soft text-ink"
          : "border-hairline bg-card text-ink-3 hover:border-hairline-2 hover:text-ink",
      ),
    )
    .attr("type", "button")
    .attr("aria-pressed", active ? "true" : "false")
    .attr("data-testid", `recipe-filter-${value}`)
    .on("click", onPress)
    .children(
      label,
      count === undefined ? null : h.span.class("font-mono text-[10px]").children(String(count)),
    )
export const RecipesLibraryView = Html.component({
  name: "RecipesLibrary",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: () => ({
    ready: false,
    error: null,
    yours: [],
    builtins: [],
    favorites: [],
    query: "",
    category: "all",
    favoritesOnly: false,
    importValue: "",
    importing: false,
    notice: null,
    noticeTone: "info",
  }),
  update: ($, message) => {
    const model = $.model
    switch (message._tag) {
      case "Mounted":
        return $.set({ ...model }).run(Load.make({}))
      case "Loaded":
        return {
          ...model,
          ready: true,
          error: null,
          yours: [...message.yours],
          builtins: [...message.builtins],
          favorites: [...message.favorites],
        }
      case "LoadFailed":
        return { ...model, ready: true, error: message.message }
      case "QueryChanged":
        return { ...model, query: message.query }
      case "CategoryChanged":
        return { ...model, category: message.category }
      case "FavoritesToggled":
        return { ...model, favoritesOnly: !model.favoritesOnly }
      case "FavoriteToggled": {
        const favorite = toggleRecipeFavorite(message.id)
        return {
          ...model,
          favorites: favorite
            ? [...new Set([message.id, ...model.favorites])]
            : model.favorites.filter((id) => id !== message.id),
        }
      }
      case "ImportValueChanged":
        return { ...model, importValue: message.value }
      case "ImportFilePicked":
        return $.set({ ...model, importing: true, notice: null }).run(
          ImportFile.make({ file: message.file }),
        )
      case "ImportRequested":
        if (model.importValue.trim().length === 0) {
          return {
            ...model,
            notice: "Paste a recipe share link or choose a recipe JSON file.",
            noticeTone: "error",
          }
        }
        return $.set({ ...model, importing: true, notice: null }).run(
          Import.make({ value: model.importValue }),
        )
      case "Imported":
        return $.set({
          ...model,
          importing: false,
          importValue: "",
          notice: `Imported “${message.name}”.`,
          noticeTone: "info",
        }).run(
          Router.Push.make({
            route: AppRoute.RecipeMine({ params: { id: message.id } }),
          }).pipe(Command.asNoop),
        )
      case "ImportFailed":
        return {
          ...model,
          importing: false,
          notice: message.message,
          noticeTone: "error",
        }
      case "RunRecipe":
        return $.run(
          Router.Push.make({
            route: message.builtin
              ? AppRoute.RecipeBuiltin({ params: { slug: message.id } })
              : AppRoute.RecipeMine({ params: { id: message.id } }),
          }).pipe(Command.asNoop),
        )
      case "EditRecipe":
        return $.run(
          Router.Push.make({
            route: AppRoute.RecipeMineEdit({ params: { id: message.id } }),
          }).pipe(Command.asNoop),
        )
      case "CustomizeRecipe":
        return $.run(Customize.make({ slug: message.slug }))
      case "Customized":
        return $.set({
          ...model,
          notice: `Saved an editable copy of “${message.name}”. The public recipe is unchanged.`,
          noticeTone: "info",
        }).run(
          Router.Push.make({
            route: AppRoute.RecipeMineEdit({ params: { id: message.id } }),
          }).pipe(Command.asNoop),
        )
      case "CustomizeFailed":
        return { ...model, notice: message.message, noticeTone: "error" }
      case "ClearFilters":
        return { ...model, query: "", category: "all", favoritesOnly: false }
      case "NoticeDismissed":
        return { ...model, notice: null }
      default:
        return model
    }
  },
  subscriptions: () => [
    Subscription.make("recipes-library-mounted", 0, () =>
      Stream.fromEffect(Effect.sync(() => Message.Mounted())),
    ),
  ],
  view: (h, model) => {
    const filter = filterOf(model)
    const yours = model.yours.filter((card) => matchesLibraryFilter(card, filter, model.favorites))
    const builtins = model.builtins.filter((card) =>
      matchesLibraryFilter(card, filter, model.favorites),
    )
    const categories = cardCategories([...model.yours, ...model.builtins])
    const filtered = !(
      filter.query.trim().length === 0 &&
      filter.category === "all" &&
      !filter.favoritesOnly
    )

    const section = (
      title: string,
      cards: ReadonlyArray<LibraryCard>,
      description: string,
      empty: View.Content<Message>,
    ) =>
      h.section
        .class("mt-6 flex flex-col gap-3")
        .attr("aria-labelledby", `recipe-section-${title.toLowerCase().replaceAll(/\s+/gu, "-")}`)
        .children(
          h.div.class("flex flex-wrap items-end justify-between gap-2").children(
            h.h2
              .id(`recipe-section-${title.toLowerCase().replaceAll(/\s+/gu, "-")}`)
              .class("m-0 text-lg font-semibold tracking-tight text-ink")
              .children(title),
            h.p.class("m-0 text-xs text-ink-3").children(description),
          ),
          cards.length === 0
            ? empty
            : h.ul
                .class("m-0 grid list-none gap-2 p-0 sm:grid-cols-2 xl:grid-cols-3")
                .children(
                  ...cards.map((card) =>
                    h.li
                      .key(card.id)
                      .children(RecipeCard(h, card, model.favorites.includes(card.id))),
                  ),
                ),
        )

    return h.div
      .class("page recipes-library")
      .attr("data-testid", "recipes-library")
      .attr("data-recipes-ready", model.ready ? "true" : "false")
      .children(
        PageHeader(h, {
          eyebrow: "Your tools",
          title: "Recipes",
          description:
            "Saved chains of local tools. Run one on a file or some text, or keep refining it in the editor; the files never enter the recipe.",
          meta: model.ready
            ? `${model.yours.length} saved ${model.yours.length === 1 ? "recipe" : "recipes"} · only on this device`
            : "Opening your recipes…",
        }),
        model.notice === null
          ? null
          : h.div
              .class(
                Html.classNames(
                  "mt-4 flex items-start justify-between gap-3 rounded-[var(--radius-field)] border px-3 py-2 text-sm",
                  model.noticeTone === "error"
                    ? "border-bad/40 bg-bad/5 text-ink-2"
                    : "border-hairline bg-card-2 text-ink-2",
                ),
              )
              .attr("role", model.noticeTone === "error" ? "alert" : "status")
              .children(
                h.span.class("min-w-0").children(model.notice),
                h.button
                  .class("shrink-0 text-xs text-ink-3 underline underline-offset-2 hover:text-ink")
                  .attr("type", "button")
                  .on("click", () => Message.NoticeDismissed())
                  .children("Dismiss"),
              ),
        h.div.class("mt-5 flex flex-col gap-3").children(
          h.label.class("flex max-w-xl flex-col gap-1.5").children(
            h.span.class("sr-only").children("Filter recipes"),
            h.input
              .class(
                "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
              )
              .attr("type", "search")
              .attr("data-testid", "recipes-filter")
              .attr("placeholder", "Filter by name or step")
              .value(model.query)
              .on("input", ({ value }) => Message.QueryChanged({ query: value })),
          ),
          h.div
            .class("flex flex-wrap items-center gap-1.5")
            .attr("role", "group")
            .attr("aria-label", "Recipe filters")
            .children(
              filterChip(
                h,
                "all",
                "All",
                model.category === "all",
                Message.CategoryChanged({ category: "all" }),
              ),
              ...categories.map((category) =>
                filterChip(
                  h,
                  category,
                  categoryName(category),
                  model.category === category,
                  Message.CategoryChanged({ category }),
                  [...model.yours, ...model.builtins].filter((card) =>
                    card.categories.includes(category),
                  ).length,
                ),
              ),
              filterChip(
                h,
                "favorites",
                "Favorites",
                model.favoritesOnly,
                Message.FavoritesToggled(),
                model.yours.filter((card) => model.favorites.includes(card.id)).length,
              ),
            ),
        ),
        model.error === null
          ? null
          : h.p.class("mt-4 text-sm text-bad").attr("role", "alert").children(model.error),
        model.ready && model.yours.length === 0 && model.builtins.length === 0
          ? EmptyState(h, {
              variant: "dashed",
              className: "mt-6",
              eyebrow: "Saved locally",
              title: "No recipes yet",
              description:
                "Use Then → under any result to chain tools, then Save as recipe. You can also start from an empty editor.",
              actions: h.div.class("flex flex-wrap gap-2").children(
                h.a
                  .class(buttonClassName({ variant: "primary" }))
                  .attr("href", "/recipes/new")
                  .children("New recipe"),
                h.a
                  .class(buttonClassName({ variant: "secondary" }))
                  .attr("href", "/tools")
                  .children("Browse tools"),
              ),
            }).attr("data-testid", "recipes-empty")
          : section(
              "Your recipes",
              yours,
              model.yours.length === 0 ? "Nothing saved yet." : "Newest first.",
              h.p
                .class(
                  "m-0 rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 py-6 text-center text-sm text-ink-3",
                )
                .children(
                  filtered
                    ? "No saved recipe matches those filters."
                    : "No saved recipes yet; import one or start from a tool.",
                ),
            ),
        model.builtins.length === 0
          ? h.p
              .class(
                "mt-6 rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 py-4 text-xs leading-relaxed text-ink-3",
              )
              .attr("data-testid", "recipes-builtin-note")
              .children(
                "Built-in recipes arrive with a catalog update. Yours already appear in ⌘K search and on the tool pages they use.",
              )
          : section(
              "Built-in recipes",
              builtins,
              "Ready-made chains. Customize saves your own editable copy; the public recipe stays unchanged.",
              h.p
                .class(
                  "m-0 rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 py-6 text-center text-sm text-ink-3",
                )
                .children("No built-in recipe matches those filters."),
            ),
        h.section
          .class(
            "mt-8 flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-card",
          )
          .attr("aria-labelledby", "import-recipe")
          .children(
            h.div
              .class("flex flex-col gap-1")
              .children(
                h.h2
                  .id("import-recipe")
                  .class("m-0 text-lg font-semibold tracking-tight text-ink")
                  .children("Import"),
                h.p
                  .class("m-0 max-w-[76ch] text-sm leading-relaxed text-ink-2")
                  .children(
                    "Paste a share link, or choose a recipe JSON file. The import is saved as a new copy on this device.",
                  ),
              ),
            h.div.class("grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]").children(
              h.input
                .class(
                  "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 font-mono text-xs text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25",
                )
                .attr("type", "text")
                .attr("data-testid", "recipe-import-link")
                .attr("placeholder", "https://liteutils.site/recipes/new#recipe=r2.…")
                .value(model.importValue)
                .on("input", ({ value }) => Message.ImportValueChanged({ value })),
              Button(h, {
                variant: "secondary",
                props: { disabled: model.importing },
                onPress: Message.ImportRequested(),
              })
                .attr("data-testid", "recipe-import-confirm")
                .children(model.importing ? "Importing…" : "Import link"),
            ),
            h.label
              .class(
                "inline-flex min-h-9 cursor-pointer items-center gap-2 self-start rounded-[var(--radius-field)] border border-dashed border-hairline-2 bg-card-2 px-3 text-xs font-medium text-ink-2 hover:bg-surface",
              )
              .children(
                h.span.children("Choose a JSON file"),
                h.input
                  .class("sr-only")
                  .attr("type", "file")
                  .attr("accept", ".json,application/json")
                  .attr("data-testid", "recipe-import-file")
                  .on("change", ({ files }) => {
                    const file = files[0]
                    return file === undefined ? undefined : Message.ImportFilePicked({ file })
                  }),
              ),
          ),
        h.p
          .class("mt-6 text-xs leading-relaxed text-ink-3")
          .children(
            "Recipe runs are single-file by default; several files on a step that handles one at a time start a stack in the background.",
          ),
      )
  },
})

export const RecipesLibrary = RecipesLibraryView
