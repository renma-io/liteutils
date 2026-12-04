import type { ToolRunInput } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import {
  clamp,
  defineTool,
  fail,
  formatBytes,
  formatNumber,
  makeFile,
  optionBoolean,
  optionNumber,
  optionString,
  requireFile,
  withSuffix,
} from "./core.ts"

type VideoFormat = "webm" | "mp4"

interface PcmAudio {
  readonly sampleRate: number
  readonly channels: ReadonlyArray<Float32Array>
  readonly duration: number
}

interface LoadedVideo {
  readonly video: HTMLVideoElement
  readonly duration: number
  readonly width: number
  readonly height: number
  readonly close: () => void
}

interface AudioRange {
  readonly start: number
  readonly end: number
}

interface GifEncoderInstance {
  writeFrame: (
    index: Uint8Array,
    width: number,
    height: number,
    options: {
      readonly palette?: ReadonlyArray<ReadonlyArray<number>>
      readonly delay?: number
      readonly repeat?: number
    },
  ) => void
  finish: () => void
  bytes: () => Uint8Array
}

type GifColorFormat = "rgb565" | "rgb444" | "rgba4444"

interface GifencModule {
  readonly GIFEncoder: (options?: {
    readonly initialCapacity?: number
    readonly auto?: boolean
  }) => GifEncoderInstance
  readonly quantize: (
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { readonly format?: GifColorFormat },
  ) => ReadonlyArray<ReadonlyArray<number>>
  readonly applyPalette: (
    rgba: Uint8Array | Uint8ClampedArray,
    palette: ReadonlyArray<ReadonlyArray<number>>,
    format?: GifColorFormat,
  ) => Uint8Array
}

interface RecordedClip {
  readonly file: File
  readonly width: number
  readonly height: number
  readonly duration: number
  readonly start: number
  readonly end: number
}

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "wave",
  "m4a",
  "aac",
  "ogg",
  "oga",
  "opus",
  "flac",
  "weba",
])

const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "webm", "mov", "ogv", "mkv"])

const MAX_VIDEO_SECONDS = 100
const MAX_GIF_FRAMES = 300
const MAX_VIDEO_PIXELS = 8_294_400

const MIME_BY_FORMAT: Readonly<Record<VideoFormat, string>> = {
  webm: "video/webm",
  mp4: "video/mp4",
}

const WEBM_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
] as const

const MP4_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1",
  "video/mp4",
] as const

const AUDIO_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const

const QUALITY_PROFILE: Readonly<
  Record<string, { readonly pixelFactor: number; readonly audioBits: number }>
> = {
  high: { pixelFactor: 0.22, audioBits: 192_000 },
  medium: { pixelFactor: 0.12, audioBits: 128_000 },
  low: { pixelFactor: 0.06, audioBits: 96_000 },
}

const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

const asciiAt = (bytes: Uint8Array, offset: number, value: string): boolean => {
  if (offset < 0 || offset + value.length > bytes.length) return false
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false
  }
  return true
}

const uint32At = (bytes: Uint8Array, offset: number, littleEndian = true): number => {
  if (offset < 0 || offset + 4 > bytes.length) return 0
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4)
  return view.getUint32(0, littleEndian)
}

const wavSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "RIFF") || !asciiAt(bytes, 8, "WAVE")) return undefined
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const chunkSize = uint32At(bytes, offset + 4, true)
    if (asciiAt(bytes, offset, "fmt ") && offset + 16 <= bytes.length) {
      const rate = uint32At(bytes, offset + 12, true)
      return rate > 0 ? rate : undefined
    }
    if (chunkSize === 0) break
    offset += 8 + chunkSize + (chunkSize % 2)
  }
  return undefined
}

const MPEG_RATES: Readonly<Record<number, ReadonlyArray<number>>> = {
  3: [44_100, 48_000, 32_000],
  2: [22_050, 24_000, 16_000],
  0: [11_025, 12_000, 8_000],
}

const mp3SampleRate = (bytes: Uint8Array): number | undefined => {
  let offset = 0
  if (asciiAt(bytes, 0, "ID3") && bytes.length >= 10) {
    const size =
      (((bytes[6] ?? 0) & 0x7f) << 21) |
      (((bytes[7] ?? 0) & 0x7f) << 14) |
      (((bytes[8] ?? 0) & 0x7f) << 7) |
      ((bytes[9] ?? 0) & 0x7f)
    offset = 10 + size
  }
  for (let index = offset; index + 4 <= bytes.length; index += 1) {
    const first = bytes[index] ?? 0
    const second = bytes[index + 1] ?? 0
    if (first !== 0xff || (second & 0xe0) !== 0xe0) continue
    const version = (second >> 3) & 3
    const layer = (second >> 1) & 3
    if (version === 1 || layer === 0) continue
    const third = bytes[index + 2] ?? 0
    const bitrateIndex = (third >> 4) & 0x0f
    const rateIndex = (third >> 2) & 3
    if (bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) continue
    const rate = MPEG_RATES[version]?.[rateIndex]
    if (rate !== undefined) return rate
  }
  return undefined
}

const flacSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "fLaC") || bytes.length < 21) return undefined
  const rate = ((bytes[18] ?? 0) << 12) | ((bytes[19] ?? 0) << 4) | ((bytes[20] ?? 0) >> 4)
  return rate > 0 ? rate : undefined
}

const oggSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "OggS") || bytes.length < 28) return undefined
  const packetStart = 27 + (bytes[26] ?? 0)
  if (asciiAt(bytes, packetStart, "OpusHead")) {
    const rate = uint32At(bytes, packetStart + 12, true)
    return rate > 0 ? rate : undefined
  }
  if ((bytes[packetStart] ?? 0) === 1 && asciiAt(bytes, packetStart + 1, "vorbis")) {
    const rate = uint32At(bytes, packetStart + 12, true)
    return rate > 0 ? rate : undefined
  }
  return undefined
}

const m4aSampleRate = (bytes: Uint8Array): number | undefined => {
  for (let index = 4; index + 20 <= bytes.length; index += 1) {
    if (!asciiAt(bytes, index, "mdhd")) continue
    const version = bytes[index + 4] ?? 0
    const rateOffset = index + (version === 1 ? 24 : 16)
    const rate = uint32At(bytes, rateOffset, false)
    if (rate >= 8_000 && rate <= 384_000) return rate
  }
  return undefined
}

const opusHeadSampleRate = (bytes: Uint8Array): number | undefined => {
  for (let index = 0; index + 16 <= bytes.length; index += 1) {
    if (!asciiAt(bytes, index, "OpusHead")) continue
    const rate = uint32At(bytes, index + 12, true)
    if (rate >= 8_000 && rate <= 384_000) return rate
  }
  return undefined
}

const detectSourceSampleRate = (file: File, bytes: Uint8Array): number | undefined => {
  const extension = extensionOf(file.name)
  const mime = file.type.toLowerCase()
  if (
    extension === "wav" ||
    extension === "wave" ||
    mime === "audio/wav" ||
    mime === "audio/x-wav"
  ) {
    return wavSampleRate(bytes)
  }
  if (extension === "mp3" || mime === "audio/mpeg") return mp3SampleRate(bytes)
  if (extension === "flac" || mime === "audio/flac" || mime === "audio/x-flac") {
    return flacSampleRate(bytes)
  }
  if (
    extension === "ogg" ||
    extension === "oga" ||
    extension === "opus" ||
    mime.includes("ogg") ||
    mime.includes("opus")
  ) {
    return oggSampleRate(bytes)
  }
  if (extension === "m4a" || mime === "audio/mp4" || mime === "audio/x-m4a") {
    return m4aSampleRate(bytes)
  }
  if (extension === "webm" || extension === "weba" || mime.includes("webm")) {
    return opusHeadSampleRate(bytes)
  }
  return undefined
}

const isAudioFile = (file: File): boolean =>
  file.type.toLowerCase().startsWith("audio/") || AUDIO_EXTENSIONS.has(extensionOf(file.name))

const isVideoFile = (file: File): boolean =>
  file.type.toLowerCase().startsWith("video/") || VIDEO_EXTENSIONS.has(extensionOf(file.name))

const isGifFile = (file: File): boolean =>
  file.type.toLowerCase() === "image/gif" || extensionOf(file.name) === "gif"

const requireMedia = (input: ToolRunInput, message: string): File => {
  const file = requireFile(input, message)
  if (!isAudioFile(file) && !isVideoFile(file)) {
    fail(
      `${file.name} is not audio or video this tool can read. Choose an MP3, M4A, Ogg, FLAC, WAV, MP4, WebM, or MOV file.`,
    )
  }
  return file
}

const requireVideo = (input: ToolRunInput, message: string): File => {
  const file = requireFile(input, message)
  if (!isVideoFile(file)) {
    fail(`${file.name} is not a video this tool can read. Choose an MP4, WebM, or MOV file.`)
  }
  return file
}

const timecode = (seconds: number): string => {
  const tenths = Math.max(0, Math.round(seconds * 10))
  const minutes = Math.floor(tenths / 600)
  const remainder = (tenths % 600) / 10
  return `${minutes}:${remainder.toFixed(1).padStart(4, "0")}`
}

const channelLabel = (count: number): string => {
  if (count <= 1) return "mono"
  if (count === 2) return "stereo"
  return `${count} channels → stereo`
}

const resolveRange = (duration: number, startValue: number, endValue: number): AudioRange => {
  if (!Number.isFinite(duration) || duration <= 0) {
    return fail("The file did not report a usable duration. Try another file.")
  }
  const requestedStart = Number.isFinite(startValue) ? Math.max(0, startValue) : 0
  if (requestedStart >= duration) {
    return fail(`The start is past the end of this file (${timecode(duration)}).`)
  }
  const start = clamp(requestedStart, 0, duration - 0.001)
  const requestedEnd = Number.isFinite(endValue) ? endValue : 0
  const end = requestedEnd === 0 ? duration : Math.min(requestedEnd, duration)
  if (end - start < 0.05) {
    return fail(
      "The selected range is empty. Make the end at least a little later than the start, or use 0 for the end.",
    )
  }
  return { start, end }
}

const createAudioContext = (sampleRate?: number): AudioContext => {
  try {
    return sampleRate === undefined ? new AudioContext() : new AudioContext({ sampleRate })
  } catch {
    try {
      return new AudioContext()
    } catch {
      return fail("This browser does not expose the Web Audio API needed to decode audio.")
    }
  }
}

const decodePcm = async (file: File, preferredRate?: number): Promise<PcmAudio> => {
  const bytes = await file.arrayBuffer()
  const detectedRate = preferredRate ?? detectSourceSampleRate(file, new Uint8Array(bytes))
  const context = createAudioContext(detectedRate)
  try {
    const decode = async (): Promise<AudioBuffer> => {
      try {
        return await context.decodeAudioData(bytes)
      } catch {
        return fail(
          `${file.name} did not decode as audio in this browser. Try a WAV, MP3, M4A, Ogg, or FLAC file, or a video with an AAC or Opus audio track.`,
        )
      }
    }
    const buffer = await decode()
    if (buffer.numberOfChannels === 0 || buffer.length === 0) {
      fail(`${file.name} has no audio samples to work with.`)
    }
    const channels: Array<Float32Array> = []
    for (let index = 0; index < buffer.numberOfChannels; index += 1) {
      channels.push(buffer.getChannelData(index).slice())
    }
    const pcm: PcmAudio = {
      sampleRate: buffer.sampleRate,
      channels,
      duration: buffer.length / buffer.sampleRate,
    }
    if (detectedRate === undefined || Math.round(detectedRate) === Math.round(pcm.sampleRate)) {
      return pcm
    }
    return resamplePcm(pcm, detectedRate)
  } finally {
    await context.close().catch(() => undefined)
  }
}

const resamplePcm = (pcm: PcmAudio, sampleRate: number): PcmAudio => {
  const target = Math.round(sampleRate)
  if (!Number.isFinite(target) || target <= 0 || target === Math.round(pcm.sampleRate)) return pcm
  const sourceLength = pcm.channels[0]?.length ?? 0
  const outputLength = Math.max(1, Math.round((sourceLength * target) / pcm.sampleRate))
  const step = pcm.sampleRate / target
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(outputLength)
    for (let index = 0; index < outputLength; index += 1) {
      const position = Math.min(index * step, Math.max(0, sourceLength - 1))
      const left = Math.floor(position)
      const right = Math.min(left + 1, sourceLength - 1)
      const weight = position - left
      const leftSample = channel[left] ?? 0
      const rightSample = channel[right] ?? leftSample
      result[index] = leftSample + (rightSample - leftSample) * weight
    }
    return result
  })
  return { sampleRate: target, channels, duration: outputLength / target }
}

const slicePcm = (pcm: PcmAudio, range: AudioRange): PcmAudio => {
  const sourceLength = pcm.channels[0]?.length ?? 0
  const startIndex = clamp(
    Math.floor(range.start * pcm.sampleRate),
    0,
    Math.max(0, sourceLength - 1),
  )
  const endIndex = clamp(Math.ceil(range.end * pcm.sampleRate), startIndex + 1, sourceLength)
  const channels = pcm.channels.map((channel) => channel.slice(startIndex, endIndex))
  return {
    sampleRate: pcm.sampleRate,
    channels,
    duration: (endIndex - startIndex) / pcm.sampleRate,
  }
}

const peakOf = (pcm: PcmAudio): number => {
  let peak = 0
  for (const channel of pcm.channels) {
    for (let index = 0; index < channel.length; index += 1) {
      const value = Math.abs(channel[index] ?? 0)
      if (value > peak) peak = value
    }
  }
  return peak
}

const normalizePcm = (
  pcm: PcmAudio,
  targetPeakDb: number,
): { readonly pcm: PcmAudio; readonly gainDb: number } => {
  const peak = peakOf(pcm)
  if (peak < 1e-6) {
    fail("This file is silent. Normalization would not make it audible.")
  }
  const target = 10 ** (clamp(targetPeakDb, -60, 0) / 20)
  const gain = target / peak
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(channel.length)
    for (let index = 0; index < channel.length; index += 1) {
      result[index] = clamp((channel[index] ?? 0) * gain, -1, 1)
    }
    return result
  })
  return {
    pcm: { sampleRate: pcm.sampleRate, channels, duration: pcm.duration },
    gainDb: 20 * Math.log10(gain),
  }
}

const channelsForWav = (pcm: PcmAudio): ReadonlyArray<Float32Array> => {
  const first = pcm.channels[0]
  if (first === undefined) return fail("There is no audio to encode.")
  if (pcm.channels.length === 1) return [first]
  return [first, pcm.channels[1] ?? first]
}

const asciiBytes = (value: string): Uint8Array =>
  Uint8Array.from(value, (character) => character.charCodeAt(0))

const encodeWav = (pcm: PcmAudio): Uint8Array => {
  const channels = channelsForWav(pcm)
  const channelCount = channels.length
  const frameCount = channels[0]?.length ?? 0
  const dataSize = frameCount * channelCount * 2
  const bytes = new Uint8Array(44 + dataSize)
  const view = new DataView(bytes.buffer)
  bytes.set(asciiBytes("RIFF"), 0)
  view.setUint32(4, 36 + dataSize, true)
  bytes.set(asciiBytes("WAVE"), 8)
  bytes.set(asciiBytes("fmt "), 12)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channelCount, true)
  view.setUint32(24, pcm.sampleRate, true)
  view.setUint32(28, pcm.sampleRate * channelCount * 2, true)
  view.setUint16(32, channelCount * 2, true)
  view.setUint16(34, 16, true)
  bytes.set(asciiBytes("data"), 36)
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = clamp(channels[channel]?.[frame] ?? 0, -1, 1)
      view.setInt16(offset, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true)
      offset += 2
    }
  }
  return bytes
}

const blobPartOf = (bytes: Uint8Array): BlobPart => {
  const buffer = bytes.buffer
  if (
    buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === buffer.byteLength
  ) {
    return buffer
  }
  return new Uint8Array(bytes).buffer
}

const audioFile = (name: string, pcm: PcmAudio): File =>
  makeFile(name, "audio/wav", [blobPartOf(encodeWav(pcm))])

const audioSummary = (
  action: string,
  source: File,
  output: File,
  pcm: PcmAudio,
  range: AudioRange,
): string =>
  [
    `${action} ${source.name}`,
    `Range: ${timecode(range.start)} – ${timecode(range.end)} (${(range.end - range.start).toFixed(1)} s)`,
    `Format: ${formatNumber(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)} · 16-bit PCM`,
    `Output: ${output.name} (${formatBytes(output.size)})`,
  ].join("\n")

const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

const context2d = (canvas: HTMLCanvasElement, readFrequently = false): CanvasRenderingContext2D => {
  const context = canvas.getContext("2d", readFrequently ? { willReadFrequently: true } : undefined)
  if (context === null) return fail("Canvas 2D is unavailable in this browser.")
  return context
}

const canvasBlob = (canvas: HTMLCanvasElement, mime = "image/png"): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("The browser could not encode this image. Try a smaller canvas size."))
        return
      }
      resolve(blob)
    }, mime)
  })

const pngBytes = async (canvas: HTMLCanvasElement): Promise<Uint8Array> => {
  const blob = await canvasBlob(canvas)
  return new Uint8Array(await blob.arrayBuffer())
}

const waitForEvent = (
  target: EventTarget,
  type: string,
  timeoutMs: number,
  message: string,
): Promise<Event> =>
  new Promise((resolve, reject) => {
    let timer = 0
    const onEvent = (event: Event) => {
      window.clearTimeout(timer)
      resolve(event)
    }
    target.addEventListener(type, onEvent, { once: true })
    timer = window.setTimeout(() => {
      target.removeEventListener(type, onEvent)
      reject(new Error(message))
    }, timeoutMs)
  })

const settleVideoDuration = async (video: HTMLVideoElement): Promise<number> => {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration

  const discovered = await new Promise<number>((resolve) => {
    let settled = false
    const finish = (value: number) => {
      if (settled) return
      settled = true
      video.ondurationchange = null
      video.ontimeupdate = null
      resolve(value)
    }
    video.ondurationchange = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) finish(video.duration)
    }
    video.ontimeupdate = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.pause()
        finish(video.duration)
      }
    }
    try {
      video.currentTime = 1e7
    } catch {
      finish(Number.NaN)
    }
    window.setTimeout(() => finish(video.duration), 2_000)
  })

  if (Number.isFinite(discovered) && discovered > 0) {
    video.pause()
    const reset = waitForEvent(
      video,
      "seeked",
      3_000,
      "The clip could not return to its start.",
    ).catch(() => undefined)
    video.currentTime = 0
    await reset
    return discovered
  }
  const seekableEnd =
    video.seekable.length > 0 ? video.seekable.end(video.seekable.length - 1) : Number.NaN
  if (Number.isFinite(seekableEnd) && seekableEnd > 0) return seekableEnd
  return video.duration
}

const loadVideo = async (file: File): Promise<LoadedVideo> => {
  const url = URL.createObjectURL(file)
  const video = document.createElement("video")
  video.preload = "auto"
  video.playsInline = true
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () =>
        reject(
          new Error(
            `Could not read ${file.name} as a video. Try an MP4, WebM, or MOV clip this browser can play.`,
          ),
        )
      video.src = url
    })
    const duration = await settleVideoDuration(video)
    if (!Number.isFinite(duration) || duration <= 0) {
      fail(`${file.name} did not report a usable duration. Re-encode it as MP4 or WebM first.`)
    }
    if (video.videoWidth < 1 || video.videoHeight < 1) {
      fail(`${file.name} has no visible video frames to process.`)
    }
    return {
      video,
      duration,
      width: video.videoWidth,
      height: video.videoHeight,
      close: () => URL.revokeObjectURL(url),
    }
  } catch (cause) {
    URL.revokeObjectURL(url)
    throw cause
  }
}

const waitForFrame = (video: HTMLVideoElement): Promise<void> =>
  new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    if (typeof video.requestVideoFrameCallback === "function") {
      video.requestVideoFrameCallback(() => finish())
    }
    window.setTimeout(finish, 120)
  })

const seekVideo = async (video: HTMLVideoElement, seconds: number): Promise<void> => {
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : seconds
  const target = clamp(seconds, 0, Math.max(0, duration - 0.001))
  if (Math.abs(video.currentTime - target) < 0.005) {
    if (video.readyState < 2) {
      await waitForEvent(video, "loadeddata", 8_000, "The clip did not become ready in time.")
    }
    await waitForFrame(video)
    return
  }
  const seeked = waitForEvent(video, "seeked", 8_000, "The clip did not seek in time.")
  video.currentTime = target
  await seeked
  await waitForFrame(video)
}

const qualityProfile = (
  value: string,
): { readonly pixelFactor: number; readonly audioBits: number } =>
  QUALITY_PROFILE[value] ?? QUALITY_PROFILE["medium"] ?? { pixelFactor: 0.12, audioBits: 128_000 }

const supportedMime = (candidates: ReadonlyArray<string>): string | undefined => {
  if (typeof MediaRecorder === "undefined") return undefined
  return candidates.find((mime) => {
    try {
      return MediaRecorder.isTypeSupported(mime)
    } catch {
      return false
    }
  })
}

const chooseVideoMime = (format: VideoFormat): string => {
  if (typeof MediaRecorder === "undefined") {
    return fail(
      "This browser has no MediaRecorder, so it cannot encode video. Try a current Chrome, Edge, or Firefox.",
    )
  }
  const chosen = supportedMime(format === "mp4" ? MP4_CANDIDATES : WEBM_CANDIDATES)
  if (chosen !== undefined) return chosen
  if (format === "mp4") {
    return fail("This browser cannot record MP4 video locally. Choose WebM as the output format.")
  }
  return fail("This browser cannot record WebM video. Try a current Chrome, Edge, or Firefox.")
}

const outputFormatFor = (file: File): VideoFormat => {
  const extension = extensionOf(file.name)
  const preferred: VideoFormat =
    extension === "mp4" || extension === "m4v" || extension === "mov" ? "mp4" : "webm"
  if (supportedMime(preferred === "mp4" ? MP4_CANDIDATES : WEBM_CANDIDATES) !== undefined)
    return preferred
  if (supportedMime(WEBM_CANDIDATES) !== undefined) return "webm"
  if (supportedMime(MP4_CANDIDATES) !== undefined) return "mp4"
  return fail("This browser cannot encode the video. Try a current Chrome, Edge, or Firefox.")
}

const evenDimension = (value: number): number => {
  const rounded = Math.max(2, Math.round(value))
  return rounded % 2 === 0 ? rounded : rounded - 1
}

const guardVideoSize = (width: number, height: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2) {
    fail("The output size must be at least 2 × 2 pixels.")
  }
  if (width * height > MAX_VIDEO_PIXELS) {
    fail(
      `That output is ${Math.round(width)} × ${Math.round(height)}. Browser video encoding stays comfortable around 4K; pick a smaller size.`,
    )
  }
}

const videoBitrate = (width: number, height: number, fps: number, quality: string): number => {
  const profile = qualityProfile(quality)
  return Math.round(clamp(width * height * fps * profile.pixelFactor, 350_000, 16_000_000))
}

const drawVideoFrame = (
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
): void => {
  if (video.readyState >= 2) {
    context.drawImage(video, 0, 0, width, height)
  }
}

const waitForPlayback = (video: HTMLVideoElement, end: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const deadline = performance.now() + Math.max(15, (end - video.currentTime) * 2 + 10) * 1_000
    const tick = () => {
      if (video.error !== null) {
        reject(new Error("The video stopped while it was being recorded. Try another file."))
        return
      }
      if (video.ended || video.currentTime >= end - 0.04) {
        resolve()
        return
      }
      if (performance.now() > deadline) {
        reject(
          new Error(
            "The clip did not reach the selected end. Try a smaller range or another file.",
          ),
        )
        return
      }
      window.setTimeout(tick, 30)
    }
    tick()
  })

const recordClip = async (
  source: File,
  options: {
    readonly start: number
    readonly end: number
    readonly width: number
    readonly height: number
    readonly fps: number
    readonly quality: string
    readonly format: VideoFormat
    readonly audio: boolean
    readonly suffix: string
  },
): Promise<RecordedClip> => {
  const loaded = await loadVideo(source)
  let audioContext: AudioContext | undefined
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let raf = 0

  try {
    const range = resolveRange(loaded.duration, options.start, options.end)
    const span = range.end - range.start
    if (span > MAX_VIDEO_SECONDS) {
      fail(
        `That section is ${timecode(span)}. Browser video encoding runs in real time, so keep clips under ${MAX_VIDEO_SECONDS} seconds.`,
      )
    }
    const width = evenDimension(options.width > 0 ? options.width : loaded.width)
    const height = evenDimension(options.height > 0 ? options.height : loaded.height)
    guardVideoSize(width, height)
    loaded.video.muted = !options.audio
    const fps = clamp(Math.round(options.fps), 1, 60)
    const mime = chooseVideoMime(options.format)
    const profile = qualityProfile(options.quality)

    if (typeof HTMLCanvasElement.prototype.captureStream !== "function") {
      fail("This browser cannot capture canvas frames, so it cannot encode video here.")
    }

    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"

    await seekVideo(loaded.video, range.start)
    drawVideoFrame(context, loaded.video, width, height)

    const canvasStream = canvas.captureStream(fps)
    stream = new MediaStream(canvasStream.getVideoTracks())

    if (options.audio) {
      audioContext = new AudioContext()
      try {
        await audioContext.resume()
      } catch {
        fail("The browser blocked audio capture. Press Run again and allow audio for this tab.")
      }
      const sourceNode = audioContext.createMediaElementSource(loaded.video)
      const destination = audioContext.createMediaStreamDestination()
      sourceNode.connect(destination)
      const audioTrack = destination.stream.getAudioTracks()[0]
      if (audioTrack !== undefined) stream.addTrack(audioTrack)
    }

    const recorderOptions: MediaRecorderOptions = {
      mimeType: mime,
      videoBitsPerSecond: videoBitrate(width, height, fps, options.quality),
    }
    if (options.audio) recorderOptions.audioBitsPerSecond = profile.audioBits
    recorder = new MediaRecorder(stream, recorderOptions)

    const chunks: Array<Blob> = []
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    const stopped = new Promise<Blob>((resolve, reject) => {
      if (recorder === undefined) {
        reject(new Error("The video recorder was not created."))
        return
      }
      recorder.onstop = () => {
        const baseMime = mime.split(";")[0] ?? mime
        resolve(new Blob(chunks, { type: baseMime }))
      }
      recorder.onerror = () => {
        reject(
          new Error(
            "The browser stopped the video recorder before it finished. Try a smaller clip.",
          ),
        )
      }
    })

    recorder.start(200)
    try {
      await loaded.video.play()
    } catch {
      fail("The browser blocked video playback before it could be recorded. Press Run again.")
    }

    const draw = () => {
      drawVideoFrame(context, loaded.video, width, height)
      raf = window.requestAnimationFrame(draw)
    }
    draw()

    await waitForPlayback(loaded.video, range.end)

    window.cancelAnimationFrame(raf)
    if (recorder.state !== "inactive") recorder.stop()
    const blob = await stopped
    loaded.video.pause()

    if (blob.size === 0) {
      fail("The recorder produced an empty file. Try a shorter clip or another output format.")
    }

    const extension = options.format
    const file = makeFile(
      withSuffix(source.name, options.suffix, extension),
      MIME_BY_FORMAT[options.format],
      [blob],
    )
    return {
      file,
      width,
      height,
      duration: span,
      start: range.start,
      end: range.end,
    }
  } finally {
    window.cancelAnimationFrame(raf)
    loaded.video.pause()
    if (recorder !== undefined && recorder.state !== "inactive") {
      try {
        recorder.stop()
      } catch {
        // The recorder may already have stopped itself.
      }
    }
    stream?.getTracks().forEach((track) => track.stop())
    if (audioContext !== undefined) await audioContext.close().catch(() => undefined)
    loaded.close()
  }
}

const videoSummary = (action: string, source: File, clip: RecordedClip, detail: string): string =>
  [
    `${action} ${source.name}`,
    detail,
    `Output: ${clip.file.name} · ${clip.width} × ${clip.height} · ${clip.duration.toFixed(1)} s · ${formatBytes(clip.file.size)}`,
    "Encoded in this tab. Keep the original if you need a pristine copy.",
  ].join("\n")

const loadGifenc = async (): Promise<GifencModule> => {
  // gifenc is plain JavaScript and ships without TypeScript declarations.
  // @ts-ignore
  const loaded = await import("gifenc")
  return loaded as unknown as GifencModule
}

const zipFiles = async (
  entries: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>,
  name: string,
): Promise<File> => {
  const { zipSync } = await import("fflate")
  const archive: Record<string, Uint8Array> = {}
  for (const entry of entries) archive[entry.name] = entry.bytes
  return makeFile(name, "application/zip", [zipSync(archive, { level: 6 })])
}

const audioTrim = defineTool(
  "audio-trimmer",
  async (input) => {
    const file = requireMedia(input, "Choose an audio file to trim.")
    const pcm = await decodePcm(file)
    const range = resolveRange(
      pcm.duration,
      optionNumber(input, "start", 0),
      optionNumber(input, "end", 0),
    )
    const clipped = slicePcm(pcm, range)
    const output = audioFile(withSuffix(file.name, "-trim", "wav"), clipped)
    return {
      files: [output],
      text: audioSummary("Trimmed", file, output, clipped, range),
    }
  },
  "Trimmed audio",
)

const extractAudio = defineTool(
  "extract-audio",
  async (input) => {
    const file = requireMedia(input, "Choose a video with a soundtrack.")
    const pcm = await decodePcm(file)
    const range = resolveRange(
      pcm.duration,
      optionNumber(input, "start", 0),
      optionNumber(input, "end", 0),
    )
    const clipped = slicePcm(pcm, range)
    const output = audioFile(withSuffix(file.name, "", "wav"), clipped)
    return {
      files: [output],
      text: [
        audioSummary("Extracted audio from", file, output, clipped, range),
        isVideoFile(file)
          ? "The video is not kept; only the soundtrack was written."
          : "The sound is copied into a new WAV; the source file is untouched.",
      ].join("\n"),
    }
  },
  "Extracted audio",
)

const audioConverter = defineTool(
  "audio-converter",
  async (input) => {
    const file = requireMedia(input, "Choose an audio file to convert.")
    const requested = optionString(input, "sampleRate", "keep")
    const parsed = requested === "keep" ? undefined : Number.parseInt(requested, 10)
    const preferred =
      parsed !== undefined && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
    const decoded = await decodePcm(file, preferred)
    const pcm = preferred === undefined ? decoded : resamplePcm(decoded, preferred)
    const range: AudioRange = { start: 0, end: pcm.duration }
    const output = audioFile(withSuffix(file.name, "", "wav"), pcm)
    return {
      files: [output],
      text: [
        audioSummary("Converted", file, output, pcm, range),
        "WAV is uncompressed 16-bit PCM. Browsers cannot encode MP3 reliably, so WAV is the safe local output.",
      ].join("\n"),
    }
  },
  "Converted audio",
)

const normalizeAudio = defineTool(
  "normalize-audio",
  async (input) => {
    const file = requireMedia(input, "Choose an audio file to normalize.")
    const pcm = await decodePcm(file)
    const targetPeak = clamp(optionNumber(input, "targetPeak", -1), -60, 0)
    const peakBefore = peakOf(pcm)
    const result = normalizePcm(pcm, targetPeak)
    const range: AudioRange = { start: 0, end: result.pcm.duration }
    const output = audioFile(withSuffix(file.name, "-normalized", "wav"), result.pcm)
    return {
      files: [output],
      text: [
        audioSummary("Normalized", file, output, result.pcm, range),
        `Peak: ${(20 * Math.log10(peakBefore)).toFixed(1)} dBFS → ${targetPeak.toFixed(1)} dBFS (gain ${result.gainDb >= 0 ? "+" : ""}${result.gainDb.toFixed(1)} dB)`,
        "Normalization applies gain only; the shape and tone of the audio do not change.",
      ].join("\n"),
    }
  },
  "Normalized audio",
)

const videoTrim = defineTool(
  "video-trim",
  async (input) => {
    const file = requireVideo(input, "Choose a video to trim.")
    const format = outputFormatFor(file)
    const clip = await recordClip(file, {
      start: optionNumber(input, "start", 0),
      end: optionNumber(input, "end", 0),
      width: 0,
      height: 0,
      fps: optionNumber(input, "fps", 30),
      quality: optionString(input, "quality", "medium"),
      format,
      audio: true,
      suffix: "-trim",
    })
    return {
      files: [clip.file],
      text: videoSummary(
        "Trimmed",
        file,
        clip,
        `Kept ${timecode(clip.start)} → ${timecode(clip.end)} (${clip.duration.toFixed(1)} s).`,
      ),
    }
  },
  "Trimmed video",
)

const videoConverter = defineTool(
  "video-converter",
  async (input) => {
    const file = requireVideo(input, "Choose a video to convert.")
    const requested = optionString(input, "format", "webm").toLowerCase()
    const format: VideoFormat = requested === "mp4" ? "mp4" : "webm"
    const clip = await recordClip(file, {
      start: 0,
      end: 0,
      width: 0,
      height: 0,
      fps: optionNumber(input, "fps", 30),
      quality: optionString(input, "quality", "medium"),
      format,
      audio: true,
      suffix: "",
    })
    return {
      files: [clip.file],
      text: videoSummary(
        "Converted",
        file,
        clip,
        `Re-encoded as ${format.toUpperCase()} with the browser's own encoder.`,
      ),
    }
  },
  "Converted video",
)

const muteVideo = defineTool(
  "mute-video",
  async (input) => {
    const file = requireVideo(input, "Choose a video to mute.")
    const format = outputFormatFor(file)
    const clip = await recordClip(file, {
      start: 0,
      end: 0,
      width: 0,
      height: 0,
      fps: optionNumber(input, "fps", 30),
      quality: optionString(input, "quality", "medium"),
      format,
      audio: false,
      suffix: "-muted",
    })
    return {
      files: [clip.file],
      text: videoSummary("Muted", file, clip, "The audio track was left out of the new file."),
    }
  },
  "Muted video",
)

const videoResize = defineTool(
  "video-resize",
  async (input) => {
    const file = requireVideo(input, "Choose a video to resize.")
    const width = evenDimension(clamp(optionNumber(input, "width", 320), 16, 3840))
    const height = evenDimension(clamp(optionNumber(input, "height", 180), 16, 2160))
    const format = outputFormatFor(file)
    const clip = await recordClip(file, {
      start: 0,
      end: 0,
      width,
      height,
      fps: optionNumber(input, "fps", 24),
      quality: optionString(input, "quality", "medium"),
      format,
      audio: true,
      suffix: `-${width}x${height}`,
    })
    return {
      files: [clip.file],
      text: videoSummary("Resized", file, clip, `New frame size: ${width} × ${height} px.`),
    }
  },
  "Resized video",
)

const audioWaveform = defineTool(
  "audio-waveform",
  async (input) => {
    const file = requireMedia(input, "Choose an audio file to draw.")
    const pcm = await decodePcm(file)
    const width = clamp(Math.round(optionNumber(input, "width", 1200)), 200, 4000)
    const height = clamp(Math.round(optionNumber(input, "height", 320)), 80, 2000)
    const color = optionString(input, "color", "#211D17")
    const background = optionString(input, "background", "#F4F0E8")
    const transparent = optionBoolean(input, "transparent", true)

    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    if (!transparent) {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
    }
    context.fillStyle = color

    const sampleCount = pcm.channels[0]?.length ?? 0
    const middle = height / 2
    const amplitude = height / 2 - 2
    for (let column = 0; column < width; column += 1) {
      const startIndex = Math.floor((column * sampleCount) / width)
      const endIndex = Math.min(
        sampleCount,
        Math.max(startIndex + 1, Math.floor(((column + 1) * sampleCount) / width)),
      )
      let low = 0
      let high = 0
      for (let channel = 0; channel < pcm.channels.length; channel += 1) {
        const samples = pcm.channels[channel]
        if (samples === undefined) continue
        for (let index = startIndex; index < endIndex; index += 1) {
          const value = samples[index] ?? 0
          if (value < low) low = value
          if (value > high) high = value
        }
      }
      const top = middle - high * amplitude
      const bottom = middle - low * amplitude
      context.fillRect(column, top, 1, Math.max(1, bottom - top))
    }

    const blob = await canvasBlob(canvas)
    const output = makeFile(withSuffix(file.name, "-waveform", "png"), "image/png", [blob])
    const peak = peakOf(pcm)
    return {
      files: [output],
      text: [
        `Rendered ${file.name}`,
        `Size: ${width} × ${height} px · ${transparent ? "transparent" : background} background`,
        `Audio: ${timecode(pcm.duration)} · ${formatNumber(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)}`,
        `Peak: ${peak > 0 ? (20 * Math.log10(peak)).toFixed(1) : "-∞"} dBFS`,
        `Output: ${output.name} (${formatBytes(output.size)})`,
      ].join("\n"),
    }
  },
  "Rendered waveform",
)

const videoToGif = defineTool(
  "video-to-gif",
  async (input) => {
    const file = requireVideo(input, "Choose a short video to turn into a GIF.")
    const loaded = await loadVideo(file)
    try {
      const range = resolveRange(
        loaded.duration,
        optionNumber(input, "start", 0),
        optionNumber(input, "end", 1.5),
      )
      const span = range.end - range.start
      const fps = clamp(Math.round(optionNumber(input, "fps", 10)), 1, 30)
      const requestedWidth = clamp(Math.round(optionNumber(input, "width", 320)), 32, 1280)
      const maxWidthForHeight = Math.max(
        32,
        Math.floor((2160 * loaded.width) / Math.max(1, loaded.height)),
      )
      const width = evenDimension(Math.min(requestedWidth, maxWidthForHeight))
      const height = evenDimension((width * loaded.height) / Math.max(1, loaded.width))
      guardVideoSize(width, height)
      const frameCount = Math.max(1, Math.ceil(span * fps))
      if (frameCount > MAX_GIF_FRAMES) {
        fail(
          `That would be ${frameCount} GIF frames. Shorten the clip or lower the frame rate; this tool tops out at ${MAX_GIF_FRAMES}.`,
        )
      }
      const loop = optionBoolean(input, "loop", true)

      const canvas = createCanvas(width, height)
      const context = context2d(canvas, true)
      const gifenc = await loadGifenc()
      const gif = gifenc.GIFEncoder({ initialCapacity: width * height, auto: true })
      const delay = Math.round(1000 / fps)

      for (let index = 0; index < frameCount; index += 1) {
        const time = Math.min(range.end - 0.001, range.start + index / fps)
        await seekVideo(loaded.video, time)
        drawVideoFrame(context, loaded.video, width, height)
        const data = context.getImageData(0, 0, width, height)
        const palette = gifenc.quantize(data.data, 256, { format: "rgb565" })
        const indexed = gifenc.applyPalette(data.data, palette, "rgb565")
        gif.writeFrame(indexed, width, height, {
          palette,
          delay,
          repeat: loop ? 0 : -1,
        })
      }
      gif.finish()
      const bytes = gif.bytes()
      const output = makeFile(withSuffix(file.name, "", "gif"), "image/gif", [blobPartOf(bytes)])
      return {
        files: [output],
        text: [
          `Turned ${file.name} into an animated GIF`,
          `Range: ${timecode(range.start)} – ${timecode(range.end)} (${span.toFixed(1)} s) · ${fps} fps · ${frameCount} frames`,
          `Size: ${width} × ${height} px · ${loop ? "loops forever" : "plays once"}`,
          `Output: ${output.name} (${formatBytes(output.size)})`,
          "GIF has a 256-color palette. Shorten the clip or reduce the width if the file is too large.",
        ].join("\n"),
      }
    } finally {
      loaded.close()
    }
  },
  "Made GIF",
)

const decodeGifFrames = async (
  file: File,
  maxFrames: number,
): Promise<{
  readonly entries: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>
  readonly width: number
  readonly height: number
  readonly total: number
  readonly fallback: boolean
}> => {
  if (typeof ImageDecoder === "undefined") {
    return decodeFirstGifFrame(file)
  }
  const supported = await ImageDecoder.isTypeSupported("image/gif").catch(() => false)
  if (!supported) return decodeFirstGifFrame(file)

  let decoder: ImageDecoder
  try {
    decoder = new ImageDecoder({
      data: await file.arrayBuffer(),
      type: "image/gif",
      preferAnimation: true,
    })
  } catch {
    return decodeFirstGifFrame(file)
  }
  try {
    await decoder.tracks.ready
    const track = decoder.tracks.selectedTrack
    if (track === null) {
      return fail(`${file.name} has no decodable GIF frames.`)
    }
    if (track.frameCount === 0) {
      return fail(`${file.name} has no decodable GIF frames.`)
    }
    const total = track.frameCount
    const count = Math.min(total, maxFrames)
    const entries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
    let width = 0
    let height = 0
    for (let index = 0; index < count; index += 1) {
      const decoded = await decoder.decode({ frameIndex: index, completeFramesOnly: true })
      const frame = decoded.image
      try {
        width = Math.max(width, frame.displayWidth)
        height = Math.max(height, frame.displayHeight)
        const canvas = createCanvas(frame.displayWidth, frame.displayHeight)
        const context = context2d(canvas)
        context.drawImage(frame, 0, 0)
        entries.push({
          name: `frame-${String(index + 1).padStart(3, "0")}.png`,
          bytes: await pngBytes(canvas),
        })
      } finally {
        frame.close()
      }
    }
    return { entries, width, height, total, fallback: false }
  } finally {
    decoder.close()
  }
}

const noop = (): void => undefined

const decodeFirstGifFrame = async (
  file: File,
): Promise<{
  readonly entries: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>
  readonly width: number
  readonly height: number
  readonly total: number
  readonly fallback: boolean
}> => {
  let source: CanvasImageSource | undefined
  let close: () => void = noop
  let width = 0
  let height = 0
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      source = bitmap
      width = bitmap.width
      height = bitmap.height
      close = () => bitmap.close()
    } catch {
      source = undefined
    }
  }
  if (source === undefined) {
    const url = URL.createObjectURL(file)
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image()
        element.onload = () => resolve(element)
        element.onerror = () => reject(new Error(`Could not read ${file.name} as an image.`))
        element.src = url
      })
      source = image
      width = image.naturalWidth
      height = image.naturalHeight
      close = () => URL.revokeObjectURL(url)
    } catch (cause) {
      URL.revokeObjectURL(url)
      throw cause
    }
  }
  try {
    if (width < 1 || height < 1) fail(`${file.name} has no visible frames.`)
    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.drawImage(source, 0, 0)
    return {
      entries: [{ name: "frame-001.png", bytes: await pngBytes(canvas) }],
      width,
      height,
      total: 1,
      fallback: true,
    }
  } finally {
    close()
  }
}

const gifFrames = defineTool(
  "gif-frames",
  async (input) => {
    const file = requireFile(input, "Choose an animated GIF or a short video.")
    const maxFrames = clamp(Math.round(optionNumber(input, "maxFrames", 120)), 1, 600)

    if (isGifFile(file)) {
      const result = await decodeGifFrames(file, maxFrames)
      const truncated = result.total > result.entries.length
      const details = [
        result.fallback
          ? "This browser cannot step through every GIF frame, so only the first frame was extracted. A current Chrome, Edge, or Firefox can extract the full animation."
          : `Extracted ${result.entries.length} of ${result.total} frames.`,
        `Frame size: ${result.width} × ${result.height} px${truncated ? " · capped by the maximum-frames setting" : ""}`,
      ]
      if (result.entries.length === 1) {
        const only = result.entries[0]
        if (only === undefined) return "No frames to extract."
        return {
          files: [makeFile(only.name, "image/png", [blobPartOf(only.bytes)])],
          text: [`Split ${file.name}`, ...details, `Output: ${only.name}`].join("\n"),
        }
      }
      const archiveName = withSuffix(file.name, "-frames", "zip")
      const archive = await zipFiles(result.entries, archiveName)
      return {
        files: [archive],
        text: [
          `Split ${file.name}`,
          ...details,
          `Output: ${archive.name} (${formatBytes(archive.size)})`,
        ].join("\n"),
      }
    }

    if (!isVideoFile(file)) {
      fail(
        `${file.name} is neither a GIF nor a video. Choose an animated GIF or a short MP4, WebM, or MOV clip.`,
      )
    }

    const loaded = await loadVideo(file)
    try {
      const fps = clamp(Math.round(optionNumber(input, "fps", 2)), 1, 15)
      guardVideoSize(loaded.width, loaded.height)
      const count = Math.min(maxFrames, Math.max(1, Math.floor(loaded.duration * fps)))
      const canvas = createCanvas(loaded.width, loaded.height)
      const context = context2d(canvas)
      const entries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
      for (let index = 0; index < count; index += 1) {
        await seekVideo(loaded.video, Math.min(loaded.duration - 0.001, index / fps))
        drawVideoFrame(context, loaded.video, loaded.width, loaded.height)
        entries.push({
          name: `frame-${String(index + 1).padStart(3, "0")}.png`,
          bytes: await pngBytes(canvas),
        })
      }
      const truncated = Math.max(1, Math.floor(loaded.duration * fps)) > count
      const archiveName = withSuffix(file.name, "-frames", "zip")
      const archive = await zipFiles(entries, archiveName)
      return {
        files: [archive],
        text: [
          `Split ${file.name} at ${fps} fps`,
          `Extracted ${entries.length} frames${truncated ? " (capped by the maximum-frames setting)" : ""}.`,
          `Frame size: ${loaded.width} × ${loaded.height} px · clip ${timecode(loaded.duration)}`,
          `Output: ${archive.name} (${formatBytes(archive.size)})`,
        ].join("\n"),
      }
    } finally {
      loaded.close()
    }
  },
  "Extracted frames",
)

const voiceRecorder = defineTool(
  "voice-recorder",
  async (input) => {
    if (typeof MediaRecorder === "undefined") {
      fail(
        "This browser has no MediaRecorder, so it cannot record audio. Try a current Chrome, Edge, Firefox, or Safari.",
      )
    }
    if (typeof navigator === "undefined" || navigator.mediaDevices === undefined) {
      fail(
        "This browser does not expose a microphone here. Open the page over HTTPS and allow microphone access.",
      )
    }
    const seconds = clamp(optionNumber(input, "duration", 5), 1, 100)
    const quality = optionString(input, "quality", "medium")
    const profile = qualityProfile(quality)
    const mime = supportedMime(AUDIO_CANDIDATES)
    if (mime === undefined) {
      return fail(
        "This browser cannot record a format it can also save. Try a current Chrome, Edge, Firefox, or Safari.",
      )
    }

    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : ""
      if (name === "NotAllowedError" || name === "SecurityError") {
        return fail(
          "Microphone access was blocked. Allow the microphone in the site controls and press Run again.",
        )
      }
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        return fail("No microphone was found. Connect one and press Run again.")
      }
      return fail(
        "The microphone could not start. Check the system input device and press Run again.",
      )
    }
    if (stream === undefined) {
      return fail(
        "The microphone could not start. Check the system input device and press Run again.",
      )
    }

    let recorder: MediaRecorder | undefined
    try {
      const recorderOptions: MediaRecorderOptions = {
        mimeType: mime,
        audioBitsPerSecond: profile.audioBits,
      }
      recorder = new MediaRecorder(stream, recorderOptions)
      const chunks: Array<Blob> = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      const stopped = new Promise<Blob>((resolve, reject) => {
        if (recorder === undefined) {
          reject(new Error("The audio recorder was not created."))
          return
        }
        recorder.onstop = () => {
          const baseMime = mime.split(";")[0] ?? mime
          resolve(new Blob(chunks, { type: baseMime }))
        }
        recorder.onerror = () => {
          reject(
            new Error(
              "The microphone stopped before the recording finished. Press Run and try again.",
            ),
          )
        }
      })
      recorder.start(250)
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, seconds * 1_000)
      })
      if (recorder.state !== "inactive") recorder.stop()
      const blob = await stopped
      if (blob.size === 0) {
        fail("The microphone produced an empty recording. Check the input level and try again.")
      }
      const extension = mime.startsWith("audio/mp4")
        ? "m4a"
        : mime.startsWith("audio/ogg")
          ? "ogg"
          : "webm"
      const output = makeFile(`memo.${extension}`, mime.split(";")[0] ?? mime, [blob])
      return {
        files: [output],
        text: [
          `Recorded ${seconds.toFixed(1)} s from the microphone.`,
          `Format: ${extension.toUpperCase()} · ${quality} quality`,
          `Output: ${output.name} (${formatBytes(output.size)})`,
          "The recording stayed in memory until this download. Nothing was uploaded.",
        ].join("\n"),
      }
    } finally {
      if (recorder !== undefined && recorder.state !== "inactive") {
        try {
          recorder.stop()
        } catch {
          // The recorder may already have stopped itself.
        }
      }
      stream.getTracks().forEach((track) => track.stop())
    }
  },
  "Recorded audio",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "video-trim": videoTrim,
  "video-converter": videoConverter,
  "extract-audio": extractAudio,
  "audio-trimmer": audioTrim,
  "audio-converter": audioConverter,
  "normalize-audio": normalizeAudio,
  "video-to-gif": videoToGif,
  "gif-frames": gifFrames,
  "voice-recorder": voiceRecorder,
  "audio-waveform": audioWaveform,
  "mute-video": muteVideo,
  "video-resize": videoResize,
}
