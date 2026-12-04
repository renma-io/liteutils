import { Command, UiSchema } from "effect/ui"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"
import { getTool, TOOL_MANIFESTS } from "@liteutils/tools-catalog"
import { inputModeUsesFiles } from "@liteutils/domain"
import { CopyText } from "../commands/CopyText.ts"
import { RecipeDelete, RecipeList, RecipeRun, RecipeSave, type RecipeLog } from "../commands/Recipe.ts"
import {
  Recipe,
  RecipeStep,
  encodeRecipe,
  listRecipes,
  newRecipe,
  parseRecipeJson,
  sharedRecipeFromHash,
} from "../recipeStore.ts"

const RecipeLogSchema = Schema.Struct({
  toolName: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
})

const Model = Schema.Struct({
  recipes: Schema.Array(Recipe),
  selectedId: Schema.String,
  name: Schema.String,
  steps: Schema.Array(RecipeStep),
  text: Schema.String,
  running: Schema.Boolean,
  logs: Schema.Array(RecipeLogSchema),
  result: Schema.String,
  error: Schema.NullOr(Schema.String),
  exportText: Schema.String,
  importText: Schema.String,
  shareUrl: Schema.String,
  copied: Schema.Boolean,
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  Loaded: { recipes: Schema.Array(Recipe) },
  Select: { id: Schema.String },
  NewRecipe: {},
  NameChanged: { name: Schema.String },
  TextChanged: { text: Schema.String },
  StepToolChanged: { index: Schema.Finite, slug: Schema.String },
  AddStep: {},
  RemoveStep: { index: Schema.Finite },
  MoveStep: { index: Schema.Finite, direction: Schema.Literals(["up", "down"]) },
  Run: {},
  Result: { text: Schema.String, logs: Schema.Array(RecipeLogSchema) },
  Saved: { recipes: Schema.Array(Recipe) },
  Deleted: { recipes: Schema.Array(Recipe) },
  Save: {},
  Delete: {},
  Export: {},
  ImportTextChanged: { value: Schema.String },
  Import: {},
  Share: {},
  Shared: { url: Schema.String },
  Copied: {},
  Error: { message: Schema.String },
})
type Message = typeof Message.Type

const defaults = (slug: string): RecipeStep => {
  const tool = getTool(slug)
  return {
    id: crypto.randomUUID(),
    toolSlug: slug,
    options: Object.fromEntries(
      (tool?.fields ?? [])
        .filter((field) => field.defaultValue !== undefined)
        .map((field) => [field.id, field.defaultValue ?? ""]),
    ),
  }
}

const TEXT_TOOLS = TOOL_MANIFESTS.filter((tool) => !inputModeUsesFiles(tool.inputMode))

const recipeOf = (model: Model): Recipe => ({
  id: model.selectedId.length === 0 ? crypto.randomUUID() : model.selectedId,
  name: model.name.trim().length === 0 ? "Untitled recipe" : model.name.trim(),
  steps: model.steps,
  createdAt: Date.now(),
})

const applyRecipe = (recipe: Recipe) => ({
  selectedId: recipe.id,
  name: recipe.name,
  steps: recipe.steps,
  logs: [] as Array<RecipeLog>,
  result: "",
  error: null,
  exportText: "",
  copied: false,
})

const emptyModel: Model = {
  recipes: [],
  selectedId: "",
  name: "Untitled recipe",
  steps: [],
  text: "",
  running: false,
  logs: [],
  result: "",
  error: null,
  exportText: "",
  importText: "",
  shareUrl: "",
  copied: false,
}

export const RecipePage = Html.component({
  name: "RecipePage",
  props: Schema.Struct({}),
  model: Model,
  message: Message,
}).make({
  init: ($) =>
    $.set({ ...emptyModel, recipes: listRecipes() }).run(
      RecipeList.make({}).pipe(Command.map((recipes) => Message.Loaded({ recipes }))),
    ),
  update: ($, message) => {
    switch (message._tag) {
      case "Loaded": {
        const shared = sharedRecipeFromHash()
        const recipes = shared === null ? message.recipes : [shared, ...message.recipes]
        const selected =
          shared ?? recipes[0] ?? { ...newRecipe(), steps: [] }
        return { ...$.model, recipes: [...recipes], ...applyRecipe(selected) }
      }
      case "Select": {
        const selected = $.model.recipes.find((recipe) => recipe.id === message.id)
        return selected === undefined ? $.model : { ...$.model, ...applyRecipe(selected) }
      }
      case "NewRecipe": {
        const recipe = newRecipe()
        return {
          ...$.model,
          ...applyRecipe(recipe),
          recipes: [...$.model.recipes, recipe],
        }
      }
      case "NameChanged":
        return { ...$.model, name: message.name }
      case "TextChanged":
        return { ...$.model, text: message.text }
      case "StepToolChanged":
        return {
          ...$.model,
          steps: $.model.steps.map((step, index) =>
            index === message.index ? defaults(message.slug) : step,
          ),
        }
      case "AddStep":
        return { ...$.model, steps: [...$.model.steps, defaults("json-format")] }
      case "RemoveStep":
        return { ...$.model, steps: $.model.steps.filter((_, index) => index !== message.index) }
      case "MoveStep": {
        const target = message.direction === "up" ? message.index - 1 : message.index + 1
        if (target < 0 || target >= $.model.steps.length) return $.model
        const steps = [...$.model.steps]
        const current = steps[message.index]
        const next = steps[target]
        if (current === undefined || next === undefined) return $.model
        steps[message.index] = next
        steps[target] = current
        return { ...$.model, steps }
      }
      case "Run":
        if ($.model.steps.length === 0) {
          return { ...$.model, error: "Add at least one step to the recipe." }
        }
        return $.set({ ...$.model, running: true, error: null, logs: [], result: "" }).run(
          RecipeRun.make({ steps: $.model.steps, text: $.model.text }).pipe(
            Command.map((result) =>
              Message.Result({ text: result.text, logs: result.logs }),
            ),
          ),
        )
      case "Result":
        return {
          ...$.model,
          running: false,
          result: message.text,
          logs: [...message.logs],
        }
      case "Save":
        return $.run(
          RecipeSave.make({ recipe: recipeOf($.model) }).pipe(
            Command.map((recipes) => Message.Saved({ recipes })),
          ),
        )
      case "Saved": {
        const current =
          $.model.recipes.find((recipe) => recipe.id === $.model.selectedId) !== undefined
            ? recipeOf($.model)
            : $.model.recipes.find((recipe) => recipe.name === $.model.name) ?? recipeOf($.model)
        return {
          ...$.model,
          recipes: [...message.recipes],
          selectedId: current.id,
          name: current.name,
          error: null,
        }
      }
      case "Delete":
        return $.run(
          RecipeDelete.make({ id: $.model.selectedId }).pipe(
            Command.map((recipes) => Message.Deleted({ recipes })),
          ),
        )
      case "Deleted": {
        const selected = message.recipes[0]
        return {
          ...$.model,
          recipes: [...message.recipes],
          ...(selected === undefined
            ? { selectedId: "", name: "Untitled recipe", steps: [], logs: [], result: "" }
            : applyRecipe(selected)),
        }
      }
      case "Export":
        return {
          ...$.model,
          exportText: JSON.stringify({ name: $.model.name, steps: $.model.steps.map((step) => ({ toolSlug: step.toolSlug, options: step.options })) }, null, 2),
        }
      case "ImportTextChanged":
        return { ...$.model, importText: message.value }
      case "Import": {
        const imported = parseRecipeJson($.model.importText)
        return imported === null
          ? { ...$.model, error: "That recipe JSON could not be read." }
          : {
              ...$.model,
              ...applyRecipe(imported),
              recipes: [...$.model.recipes, imported],
            }
      }
      case "Share": {
        if (typeof window === "undefined") return $.model
        const url = `${window.location.origin}/recipes#recipe=${encodeRecipe(recipeOf($.model))}`
        return $.set({ ...$.model, shareUrl: url }).run(
          CopyText.make({ text: url }).pipe(Command.map(() => Message.Copied())),
        )
      }
      case "Shared":
        return { ...$.model, shareUrl: message.url }
      case "Copied":
        return { ...$.model, copied: true }
      case "Error":
        return { ...$.model, running: false, error: message.message }
      default:
        return $.model
    }
  },
  view: (h, model) => {
    const failed = model.logs.some((log) => log.status === "failed")
    return h.div.class("page recipes-page").children(
      h.header.class("page-hero").children(
        h.p.class("eyebrow").children("Recipes"),
        h.h1.children("Chain a few tools. Keep the recipe."),
        h.p.class("tool-lede").children(
          "A recipe is an ordered list of local tools. Each step hands its text to the next. Save it, reload it, share the recipe — never the files.",
        ),
      ),
      h.div.class("recipe-layout").children(
        h.aside.class("recipe-shelf").children(
          h.div.class("result-head").children(
            h.h3.children("Saved recipes"),
            Button(h, { onPress: Message.NewRecipe() })
              .class("secondary-button small-button")
              .children("New"),
          ),
          h.ul.class("recipe-list").children(
            ...model.recipes.map((recipe) =>
              h.li.key(recipe.id).children(
                h.button
                  .class(`recipe-link ${recipe.id === model.selectedId ? "is-active" : ""}`)
                  .attr("type", "button")
                  .on("click", Message.Select({ id: recipe.id }))
                  .children(
                    h.span.children(recipe.name),
                    h.span.class("muted").children(`${recipe.steps.length} steps`),
                  ),
              ),
            ),
          ),
          h.p.class("recipe-note").children(
            "Starter recipes use the local text tools. File steps can be added in a later pass without changing the recipe format.",
          ),
        ),
        h.section.class("recipe-editor").children(
          h.div.class("index-card").children(
            h.p.class("card-kicker").children("Recipe"),
            h.label.attr("for", "recipe-name").children("Name"),
            h.input
              .id("recipe-name")
              .class("field-input")
              .attr("data-testid", "recipe-name")
              .value(model.name)
              .on("input", ({ value }) => Message.NameChanged({ name: value })),
            h.div.class("recipe-steps").children(
              ...model.steps.map((step, index) => {
                const tool = getTool(step.toolSlug)
                return h.div.class("recipe-step").key(step.id).children(
                  h.span.class("step-number").children(String(index + 1).padStart(2, "0")),
                  h.div.class("step-body").children(
                    h.select
                      .class("field-input")
                      .attr("aria-label", `Step ${index + 1} tool`)
                      .value(step.toolSlug)
                      .on("change", ({ value }) =>
                        Message.StepToolChanged({ index, slug: value }),
                      )
                      .children(
                        ...TEXT_TOOLS.map((candidate) =>
                          h.option
                            .key(candidate.slug)
                            .attr("value", candidate.slug)
                            .children(candidate.name),
                        ),
                      ),
                    h.p.class("field-hint").children(tool?.description ?? ""),
                  ),
                  h.div.class("step-actions").children(
                    Button(h, { onPress: Message.MoveStep({ index, direction: "up" }) })
                      .class("link-button")
                      .children("↑"),
                    Button(h, { onPress: Message.MoveStep({ index, direction: "down" }) })
                      .class("link-button")
                      .children("↓"),
                    Button(h, { onPress: Message.RemoveStep({ index }) })
                      .class("link-button")
                      .children("Remove"),
                  ),
                )
              }),
            ),
            h.div.class("recipe-step-actions").children(
              Button(h, { onPress: Message.AddStep() })
                .class("secondary-button")
                .children("Add a step"),
              h.span.class("muted").children("Steps run top to bottom, text in → text out."),
            ),
            h.label.attr("for", "recipe-input").children("Starting text"),
            h.textarea
              .id("recipe-input")
              .class("tool-text-input")
              .attr("data-testid", "recipe-input")
              .value(model.text)
              .on("input", ({ value }) => Message.TextChanged({ text: value })),
            h.div.class("recipe-buttons").children(
              Button(h, { onPress: Message.Run() })
                .class("primary-button")
                .attr("data-testid", "run-recipe")
                .children(model.running ? "Running the chain…" : "Run the recipe"),
              Button(h, { onPress: Message.Save() })
                .class("secondary-button")
                .attr("data-testid", "save-recipe")
                .children("Save"),
              Button(h, { onPress: Message.Delete() }).class("secondary-button danger-button").children("Delete"),
            ),
            model.error === null ? null : h.p.class("tool-error").attr("role", "alert").children(model.error),
          ),
          h.section.class("recipe-run").children(
            h.h3.children("Run"),
            model.logs.length === 0
              ? h.p.class("muted").children("Step results appear here once the recipe runs.")
              : h.ol.class("recipe-log").children(
                  ...model.logs.map((log: RecipeLog, index) =>
                    h.li.key(`${log.toolName}-${index}`).class(`log-${log.status}`).children(
                      h.span.class("status-mark").children(log.status === "done" ? "DONE" : "STOPPED"),
                      h.div.children(h.strong.children(log.toolName), h.span.class("muted").children(log.detail)),
                    ),
                  ),
                ),
            model.result.length === 0
              ? null
              : h.pre.class("receipt").attr("data-testid", "recipe-result").children(model.result),
            failed
              ? h.p.class("muted").children("The failed step stopped the chain. Earlier steps were kept.")
              : null,
          ),
          h.section.class("recipe-portability").children(
            h.h3.children("Move it around"),
            h.div.class("recipe-portability-actions").children(
              Button(h, { onPress: Message.Export() }).class("secondary-button").children("Export JSON"),
              Button(h, { onPress: Message.Share() }).class("secondary-button").children("Copy share link"),
            ),
            model.shareUrl.length === 0
              ? null
              : h.input
                  .class("field-input")
                  .attr("readonly", "")
                  .attr("aria-label", "Share link")
                  .value(model.shareUrl),
            model.exportText.length === 0
              ? null
              : h.textarea
                  .class("tool-text-input")
                  .attr("readonly", "")
                  .attr("aria-label", "Exported recipe JSON")
                  .value(model.exportText),
            h.label.attr("for", "recipe-import").children("Import JSON"),
            h.textarea
              .id("recipe-import")
              .class("tool-text-input")
              .attr("placeholder", "Paste an exported recipe here.")
              .value(model.importText)
              .on("input", ({ value }) => Message.ImportTextChanged({ value })),
            Button(h, { onPress: Message.Import() }).class("secondary-button").children("Import recipe"),
          ),
        ),
      ),
    )
  },
})
