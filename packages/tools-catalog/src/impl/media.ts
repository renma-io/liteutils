import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "video-trim",
  run: () => notImplemented("video-trim", "native"),
}

const tool1: ToolModule = {
  slug: "video-converter",
  run: () => notImplemented("video-converter", "native"),
}

const tool2: ToolModule = {
  slug: "extract-audio",
  run: () => notImplemented("extract-audio", "native"),
}

const tool3: ToolModule = {
  slug: "audio-trimmer",
  run: () => notImplemented("audio-trimmer", "native"),
}

const tool4: ToolModule = {
  slug: "audio-converter",
  run: () => notImplemented("audio-converter", "native"),
}

const tool5: ToolModule = {
  slug: "normalize-audio",
  run: () => notImplemented("normalize-audio", "native"),
}

const tool6: ToolModule = {
  slug: "video-to-gif",
  run: () => notImplemented("video-to-gif", "native"),
}

const tool7: ToolModule = {
  slug: "gif-frames",
  run: () => notImplemented("gif-frames", "native"),
}

const tool8: ToolModule = {
  slug: "voice-recorder",
  run: () => notImplemented("voice-recorder", "native"),
}

const tool9: ToolModule = {
  slug: "audio-waveform",
  run: () => notImplemented("audio-waveform", "native"),
}

const tool10: ToolModule = {
  slug: "mute-video",
  run: () => notImplemented("mute-video", "native"),
}

const tool11: ToolModule = {
  slug: "video-resize",
  run: () => notImplemented("video-resize", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "video-trim": tool0,
  "video-converter": tool1,
  "extract-audio": tool2,
  "audio-trimmer": tool3,
  "audio-converter": tool4,
  "normalize-audio": tool5,
  "video-to-gif": tool6,
  "gif-frames": tool7,
  "voice-recorder": tool8,
  "audio-waveform": tool9,
  "mute-video": tool10,
  "video-resize": tool11,
}
