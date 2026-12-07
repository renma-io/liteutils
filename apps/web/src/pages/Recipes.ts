/**
 * The library and the run page share the recipe store, flow editor and result
 * renderers, so they ship as one lazy chunk. That keeps the prerendered shell
 * inside its entry budget while `/recipes` can warm the run page it links to.
 */
export { RecipesLibrary } from "./RecipesLibrary.ts"
export { RecipeRunPage } from "./RecipeRunPage.ts"
