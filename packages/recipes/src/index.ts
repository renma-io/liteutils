import type { BuiltinRecipeDefinition } from "@liteutils/toolkit"
import audioCleanup from "./audio-cleanup.ts"
import cleanDataset from "./clean-dataset.ts"
import codeScreenshot from "./code-screenshot.ts"
import docsToJson from "./docs-to-json.ts"
import jsonHandoff from "./json-handoff.ts"
import officeHandout from "./office-handout.ts"
import pdfImageContactSheet from "./pdf-image-contact-sheet.ts"
import pdfEmailExtractor from "./pdf-email-extractor.ts"
import pdfToSocialImages from "./pdf-to-social-images.ts"
import photoAlbumPdf from "./photo-album-pdf.ts"
import pdfPrintPack from "./pdf-print-pack.ts"
import podcastEpisode from "./podcast-episode.ts"
import privatePhotoPack from "./private-photo-pack.ts"
import publishReadyScreenshot from "./publish-ready-screenshot.ts"
import redactAndFlatten from "./redact-and-flatten.ts"
import redactAndTidy from "./redact-and-tidy.ts"
import socialCard from "./social-card.ts"
import titleWorkshop from "./title-workshop.ts"
import watermarkedPdf from "./watermarked-pdf.ts"
import webReadyImage from "./web-ready-image.ts"
import webReadyImages from "./web-ready-images.ts"
import webReadyPhoto from "./web-ready-photo.ts"

/**
 * The public built-in recipes, in library order. One file per recipe; the
 * catalog generator validates every field, port, copy rule and legacy opt-in.
 */
export const BUILTIN_RECIPES: ReadonlyArray<BuiltinRecipeDefinition> = [
  audioCleanup,
  cleanDataset,
  codeScreenshot,
  docsToJson,
  redactAndTidy,
  titleWorkshop,
  jsonHandoff,
  officeHandout,
  publishReadyScreenshot,
  redactAndFlatten,
  podcastEpisode,
  webReadyImage,
  webReadyImages,
  webReadyPhoto,
  pdfToSocialImages,
  pdfImageContactSheet,
  pdfEmailExtractor,
  privatePhotoPack,
  photoAlbumPdf,
  watermarkedPdf,
  socialCard,
  pdfPrintPack,
]

const BY_SLUG = new Map(BUILTIN_RECIPES.map((recipe) => [recipe.slug, recipe]))

export const getBuiltinRecipe = (slug: string): BuiltinRecipeDefinition | undefined =>
  BY_SLUG.get(slug)

export const BUILTIN_RECIPE_SLUGS: ReadonlyArray<string> = BUILTIN_RECIPES.map(
  (recipe) => recipe.slug,
)

export type { BuiltinRecipeDefinition } from "@liteutils/toolkit"
