import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const videoTrim: ToolModule = {
  slug: "video-trim",
  run: () => notImplemented("video-trim", "media"),
}

const audioConvert: ToolModule = {
  slug: "audio-convert",
  run: () => notImplemented("audio-convert", "media"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "video-trim": videoTrim,
  "audio-convert": audioConvert,
}
