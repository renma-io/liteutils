import { fmt } from "@liteutils/toolkit"
import {
  blobPartOf,
  clamp,
  context2d,
  createCanvas,
  MediaInputError,
  MAX_VIDEO_PIXELS,
  MAX_VIDEO_SECONDS,
  mediaInputError,
  pngBytes,
  timecode,
  withSuffix,
  type VideoFormat,
} from "./media.ts"
import { zipAtLevel } from "./zip.ts"

/**
 * DOM video recording and GIF helpers copied from the frozen media drawer.
 *
 * Every function is lazy: importing this module in Node does not touch
 * `document`, `MediaRecorder`, `AudioContext` or `ImageDecoder`. The browser
 * path runs on the main thread and accepts an `AbortSignal` at every wait.
 */

export interface LoadedVideo {
  readonly video: HTMLVideoElement
  readonly duration: number
  readonly width: number
  readonly height: number
  readonly close: () => void
}

export interface RecordedClip {
  readonly file: File
  readonly width: number
  readonly height: number
  readonly duration: number
  readonly start: number
  readonly end: number
}

export interface GifFrameEntries {
  readonly entries: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>
  readonly width: number
  readonly height: number
  readonly total: number
  readonly fallback: boolean
}

export interface GifencModule {
  readonly GIFEncoder: (options?: {
    readonly initialCapacity?: number
    readonly auto?: boolean
  }) => {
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
  readonly quantize: (
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { readonly format?: "rgb565" | "rgb444" | "rgba4444" },
  ) => ReadonlyArray<ReadonlyArray<number>>
  readonly applyPalette: (
    rgba: Uint8Array | Uint8ClampedArray,
    palette: ReadonlyArray<ReadonlyArray<number>>,
    format?: "rgb565" | "rgb444" | "rgba4444",
  ) => Uint8Array
}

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

const QUALITY_PROFILE: Readonly<
  Record<string, { readonly pixelFactor: number; readonly audioBits: number }>
> = {
  high: { pixelFactor: 0.22, audioBits: 192_000 },
  medium: { pixelFactor: 0.12, audioBits: 128_000 },
  low: { pixelFactor: 0.06, audioBits: 96_000 },
}

export const qualityProfile = (
  value: string,
): { readonly pixelFactor: number; readonly audioBits: number } =>
  QUALITY_PROFILE[value] ?? QUALITY_PROFILE["medium"] ?? { pixelFactor: 0.12, audioBits: 128_000 }

export const supportedMime = (candidates: ReadonlyArray<string>): string | undefined => {
  if (typeof MediaRecorder === "undefined") return undefined
  return candidates.find((mime) => {
    try {
      return MediaRecorder.isTypeSupported(mime)
    } catch {
      return false
    }
  })
}

export const chooseVideoMime = (format: VideoFormat): string => {
  if (typeof MediaRecorder === "undefined") {
    return mediaInputError(
      "This browser has no MediaRecorder, so it cannot encode video. Try a current Chrome, Edge, or Firefox.",
    )
  }
  const chosen = supportedMime(format === "mp4" ? MP4_CANDIDATES : WEBM_CANDIDATES)
  if (chosen !== undefined) return chosen
  if (format === "mp4") {
    return mediaInputError(
      "This browser cannot record MP4 video locally. Choose WebM as the output format.",
    )
  }
  return mediaInputError(
    "This browser cannot record WebM video. Try a current Chrome, Edge, or Firefox.",
  )
}

export const outputFormatFor = (file: File): VideoFormat => {
  const dot = file.name.lastIndexOf(".")
  const extension = dot === -1 ? "" : file.name.slice(dot + 1).toLowerCase()
  const preferred: VideoFormat =
    extension === "mp4" || extension === "m4v" || extension === "mov" ? "mp4" : "webm"
  if (supportedMime(preferred === "mp4" ? MP4_CANDIDATES : WEBM_CANDIDATES) !== undefined) {
    return preferred
  }
  if (supportedMime(WEBM_CANDIDATES) !== undefined) return "webm"
  if (supportedMime(MP4_CANDIDATES) !== undefined) return "mp4"
  return mediaInputError(
    "This browser cannot encode the video. Try a current Chrome, Edge, or Firefox.",
  )
}

export const evenDimension = (value: number): number => {
  const rounded = Math.max(2, Math.round(value))
  return rounded % 2 === 0 ? rounded : rounded - 1
}

export const guardVideoSize = (width: number, height: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2) {
    mediaInputError("The output size must be at least 2 × 2 pixels.")
  }
  if (width * height > MAX_VIDEO_PIXELS) {
    mediaInputError(
      `That output is ${Math.round(width)} × ${Math.round(height)}. Browser video encoding stays comfortable around 4K; pick a smaller size.`,
    )
  }
}

export const videoBitrate = (
  width: number,
  height: number,
  fps: number,
  quality: string,
): number => {
  const profile = qualityProfile(quality)
  return Math.round(clamp(width * height * fps * profile.pixelFactor, 350_000, 16_000_000))
}

const checkAbort = (signal?: AbortSignal): void => {
  if (signal?.aborted === true) throw new DOMException("The job was cancelled.", "AbortError")
}

const waitForEvent = (
  target: EventTarget,
  type: string,
  timeoutMs: number,
  message: string,
  signal?: AbortSignal,
): Promise<Event> =>
  new Promise((resolve, reject) => {
    let settled = false
    const finish = (): boolean => {
      if (settled) return false
      settled = true
      window.clearTimeout(timer)
      target.removeEventListener(type, onEvent)
      signal?.removeEventListener("abort", onAbort)
      return true
    }
    const onEvent = (event: Event) => {
      if (finish()) resolve(event)
    }
    const onAbort = () => {
      if (finish()) reject(new DOMException("The job was cancelled.", "AbortError"))
    }
    const timer = window.setTimeout(() => {
      if (finish()) reject(new MediaInputError(message))
    }, timeoutMs)
    target.addEventListener(type, onEvent, { once: true })
    signal?.addEventListener("abort", onAbort, { once: true })
  })

const settleVideoDuration = async (
  video: HTMLVideoElement,
  signal?: AbortSignal,
): Promise<number> => {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration

  const discovered = await new Promise<number>((resolve, reject) => {
    let settled = false
    let timer = 0
    const cleanup = (): void => {
      video.ondurationchange = null
      video.ontimeupdate = null
      window.clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
    }
    const finish = (value: number) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }
    const onAbort = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new DOMException("The job was cancelled.", "AbortError"))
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
    signal?.addEventListener("abort", onAbort, { once: true })
    try {
      video.currentTime = 1e7
    } catch {
      finish(Number.NaN)
    }
    timer = window.setTimeout(() => finish(video.duration), 2_000)
  })

  if (Number.isFinite(discovered) && discovered > 0) {
    video.pause()
    const reset = waitForEvent(
      video,
      "seeked",
      3_000,
      "The clip could not return to its start.",
      signal,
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

export const loadVideo = async (file: File, signal?: AbortSignal): Promise<LoadedVideo> => {
  checkAbort(signal)
  const url = URL.createObjectURL(file)
  const video = document.createElement("video")
  video.preload = "auto"
  video.playsInline = true
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false
      const cleanup = (): void => {
        video.onloadedmetadata = null
        video.onerror = null
        signal?.removeEventListener("abort", onAbort)
      }
      const finish = (action: () => void): void => {
        if (settled) return
        settled = true
        cleanup()
        action()
      }
      const onAbort = () => {
        finish(() => reject(new DOMException("The job was cancelled.", "AbortError")))
      }
      video.onloadedmetadata = () => finish(resolve)
      video.onerror = () =>
        finish(() =>
          reject(
            new MediaInputError(
              `Could not read ${file.name} as a video. Try an MP4, WebM, or MOV clip this browser can play.`,
            ),
          ),
        )
      signal?.addEventListener("abort", onAbort, { once: true })
      video.src = url
    })
    const duration = await settleVideoDuration(video, signal)
    if (!Number.isFinite(duration) || duration <= 0) {
      mediaInputError(
        `${file.name} did not report a usable duration. Re-encode it as MP4 or WebM first.`,
      )
    }
    if (video.videoWidth < 1 || video.videoHeight < 1) {
      mediaInputError(`${file.name} has no visible video frames to process.`)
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

export const waitForFrame = (video: HTMLVideoElement, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    let settled = false
    let callbackId = 0
    let timer = 0
    const cleanup = (): void => {
      window.clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
      if (callbackId !== 0 && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(callbackId)
      }
    }
    const finish = (action: () => void): void => {
      if (settled) return
      settled = true
      cleanup()
      action()
    }
    const onAbort = () => {
      finish(() => reject(new DOMException("The job was cancelled.", "AbortError")))
    }
    if (typeof video.requestVideoFrameCallback === "function") {
      callbackId = video.requestVideoFrameCallback(() => finish(resolve))
    }
    timer = window.setTimeout(() => finish(resolve), 120)
    signal?.addEventListener("abort", onAbort, { once: true })
  })

export const seekVideo = async (
  video: HTMLVideoElement,
  seconds: number,
  signal?: AbortSignal,
): Promise<void> => {
  checkAbort(signal)
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : seconds
  const target = clamp(seconds, 0, Math.max(0, duration - 0.001))
  if (Math.abs(video.currentTime - target) < 0.005) {
    if (video.readyState < 2) {
      await waitForEvent(
        video,
        "loadeddata",
        8_000,
        "The clip did not become ready in time.",
        signal,
      )
    }
    await waitForFrame(video, signal)
    return
  }
  const seeked = waitForEvent(video, "seeked", 8_000, "The clip did not seek in time.", signal)
  video.currentTime = target
  await seeked
  await waitForFrame(video, signal)
}

export const drawVideoFrame = (
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
): void => {
  if (video.readyState >= 2) {
    context.drawImage(video, 0, 0, width, height)
  }
}

const waitForPlayback = (
  video: HTMLVideoElement,
  end: number,
  signal: AbortSignal,
  onTick?: (fraction: number) => void,
  rate = 1,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const startedAt = video.currentTime
    const span = Math.max(0.001, end - startedAt)
    const deadline =
      performance.now() +
      Math.max(15, ((end - video.currentTime) / Math.max(0.25, rate)) * 2 + 10) * 1_000
    let settled = false
    let timer = 0
    const cleanup = (): void => {
      window.clearTimeout(timer)
      signal.removeEventListener("abort", onAbort)
    }
    const finish = (action: () => void): void => {
      if (settled) return
      settled = true
      cleanup()
      action()
    }
    const onAbort = () => {
      finish(() => reject(new DOMException("The job was cancelled.", "AbortError")))
    }
    const tick = () => {
      if (signal.aborted) {
        onAbort()
        return
      }
      if (video.error !== null) {
        finish(() =>
          reject(
            new MediaInputError("The video stopped while it was being recorded. Try another file."),
          ),
        )
        return
      }
      onTick?.(clamp((video.currentTime - startedAt) / span, 0, 1))
      if (video.ended || video.currentTime >= end - 0.04) {
        finish(resolve)
        return
      }
      if (performance.now() > deadline) {
        finish(() =>
          reject(
            new MediaInputError(
              "The clip did not reach the selected end. Try a smaller range or another file.",
            ),
          ),
        )
        return
      }
      timer = window.setTimeout(tick, 30)
    }
    signal.addEventListener("abort", onAbort, { once: true })
    tick()
  })

const abortable = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    let settled = false
    const cleanup = (): void => signal.removeEventListener("abort", onAbort)
    const onAbort = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new DOMException("The job was cancelled.", "AbortError"))
    }
    signal.addEventListener("abort", onAbort, { once: true })
    promise.then(
      (value) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(value)
      },
      (cause: unknown) => {
        if (settled) return
        settled = true
        cleanup()
        reject(cause)
      },
    )
  })

export interface RecordClipOptions {
  readonly start: number
  readonly end: number
  readonly width: number
  readonly height: number
  readonly fps: number
  readonly quality: string
  readonly format: VideoFormat
  readonly audio: boolean
  readonly suffix: string
  readonly signal: AbortSignal
  readonly progress: (pct: number, stage: string) => void
  /** Optional source crop in video pixels. */
  readonly crop?: CropBox
  /** Optional output scale when width and height are 0. */
  readonly scale?: number
  readonly rotation?: VideoRotation
  readonly flip?: VideoFlip
  /** Source playback rate; 1 records at normal speed. */
  readonly playbackRate?: number
}

export interface CropBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type VideoRotation = 0 | 90 | 180 | 270
export type VideoFlip = "none" | "horizontal" | "vertical"

export interface ResolvedCrop {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Clamp a numeric crop box to a source frame. A width or height of 0 (or less)
 * means "to the remaining edge", and the box never starts past the last two
 * pixels so a crop always leaves an encodable frame.
 */
export const resolveCropBox = (
  sourceWidth: number,
  sourceHeight: number,
  box?: CropBox,
): ResolvedCrop => {
  const safeWidth = Math.max(2, Math.round(sourceWidth))
  const safeHeight = Math.max(2, Math.round(sourceHeight))
  if (box === undefined) {
    return { x: 0, y: 0, width: safeWidth, height: safeHeight }
  }
  const x = Math.min(Math.max(0, Math.round(box.x)), safeWidth - 2)
  const y = Math.min(Math.max(0, Math.round(box.y)), safeHeight - 2)
  const remainingWidth = safeWidth - x
  const remainingHeight = safeHeight - y
  const width =
    box.width <= 0 ? remainingWidth : Math.min(remainingWidth, Math.max(2, Math.round(box.width)))
  const height =
    box.height <= 0
      ? remainingHeight
      : Math.min(remainingHeight, Math.max(2, Math.round(box.height)))
  return { x, y, width, height }
}

const drawRecordFrame = (
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  crop: ResolvedCrop,
  width: number,
  height: number,
  rotation: VideoRotation,
  flip: VideoFlip,
): void => {
  if (video.readyState < 2) return
  context.save()
  context.translate(width / 2, height / 2)
  context.rotate((rotation * Math.PI) / 180)
  context.scale(flip === "horizontal" ? -1 : 1, flip === "vertical" ? -1 : 1)
  const frameWidth = rotation % 180 === 0 ? width : height
  const frameHeight = rotation % 180 === 0 ? height : width
  context.drawImage(
    video,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    -frameWidth / 2,
    -frameHeight / 2,
    frameWidth,
    frameHeight,
  )
  context.restore()
}

export const recordClip = async (
  source: File,
  options: RecordClipOptions,
): Promise<RecordedClip> => {
  const { signal, progress } = options
  progress(2, "Reading video")
  const loaded = await loadVideo(source, signal)
  let audioContext: AudioContext | undefined
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let raf = 0

  try {
    const range = resolveVideoRange(loaded.duration, options.start, options.end)
    const span = range.end - range.start
    const rate = clamp(options.playbackRate ?? 1, 0.25, 4)
    if (span > MAX_VIDEO_SECONDS) {
      mediaInputError(
        `That section is ${timecode(span)}. Browser video encoding runs in real time, so keep clips under ${MAX_VIDEO_SECONDS} seconds.`,
      )
    }
    const crop = resolveCropBox(loaded.width, loaded.height, options.crop)
    const rotation = options.rotation ?? 0
    const flip = options.flip ?? "none"
    const scale = clamp(options.scale ?? 1, 0.1, 1)
    const baseWidth = options.width > 0 ? options.width : crop.width * scale
    const baseHeight = options.height > 0 ? options.height : crop.height * scale
    const width = evenDimension(rotation % 180 === 0 ? baseWidth : baseHeight)
    const height = evenDimension(rotation % 180 === 0 ? baseHeight : baseWidth)
    guardVideoSize(width, height)
    loaded.video.muted = !options.audio
    loaded.video.playbackRate = rate
    const fps = clamp(Math.round(options.fps), 1, 60)
    const mime = chooseVideoMime(options.format)
    const profile = qualityProfile(options.quality)

    if (typeof HTMLCanvasElement.prototype.captureStream !== "function") {
      mediaInputError("This browser cannot capture canvas frames, so it cannot encode video here.")
    }

    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"

    progress(5, "Seeking the clip")
    await seekVideo(loaded.video, range.start, signal)
    drawRecordFrame(context, loaded.video, crop, width, height, rotation, flip)

    const canvasStream = canvas.captureStream(fps)
    stream = new MediaStream(canvasStream.getVideoTracks())

    if (options.audio) {
      audioContext = new AudioContext()
      try {
        await audioContext.resume()
      } catch {
        mediaInputError(
          "The browser blocked audio capture. Press Run again and allow audio for this tab.",
        )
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
          new MediaInputError(
            "The browser stopped the video recorder before it finished. Try a smaller clip.",
          ),
        )
      }
    })

    recorder.start(200)
    progress(8, "Starting the recorder")
    try {
      await loaded.video.play()
    } catch {
      mediaInputError(
        "The browser blocked video playback before it could be recorded. Press Run again.",
      )
    }

    const draw = () => {
      drawRecordFrame(context, loaded.video, crop, width, height, rotation, flip)
      raf = window.requestAnimationFrame(draw)
    }
    draw()

    await waitForPlayback(
      loaded.video,
      range.end,
      signal,
      (fraction) => {
        progress(10 + Math.round(fraction * 80), "Recording")
      },
      rate,
    )

    progress(92, "Finishing the recording")
    window.cancelAnimationFrame(raf)
    if (recorder.state !== "inactive") recorder.stop()
    const blob = await abortable(stopped, signal)
    loaded.video.pause()

    if (blob.size === 0) {
      mediaInputError(
        "The recorder produced an empty file. Try a shorter clip or another output format.",
      )
    }

    const file = new File([blob], withSuffix(source.name, options.suffix, options.format), {
      type: MIME_BY_FORMAT[options.format],
    })
    progress(100, "Done")
    return {
      file,
      width,
      height,
      duration: span / rate,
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

const resolveVideoRange = (
  duration: number,
  startValue: number,
  endValue: number,
): { readonly start: number; readonly end: number } => {
  if (!Number.isFinite(duration) || duration <= 0) {
    return mediaInputError("The file did not report a usable duration. Try another file.")
  }
  const requestedStart = Number.isFinite(startValue) ? Math.max(0, startValue) : 0
  if (requestedStart >= duration) {
    return mediaInputError(`The start is past the end of this file (${timecode(duration)}).`)
  }
  const start = clamp(requestedStart, 0, duration - 0.001)
  const requestedEnd = Number.isFinite(endValue) ? endValue : 0
  const end = requestedEnd === 0 ? duration : Math.min(requestedEnd, duration)
  if (end - start < 0.05) {
    return mediaInputError(
      "The selected range is empty. Make the end at least a little later than the start, or use 0 for the end.",
    )
  }
  return { start, end }
}

export const videoSummary = (
  action: string,
  source: File,
  clip: RecordedClip,
  detail: string,
): string =>
  [
    `${action} ${source.name}`,
    detail,
    `Output: ${clip.file.name} · ${clip.width} × ${clip.height} · ${clip.duration.toFixed(1)} s · ${fmt.bytes(clip.file.size)}`,
    "Encoded in this tab. Keep the original if you need a pristine copy.",
  ].join("\n")

export const loadGifenc = async (): Promise<GifencModule> => {
  // gifenc 1.0.3 ships untyped JavaScript; the module surface is declared above.
  // @ts-expect-error -- no declaration file is published for the package.
  const loaded: unknown = await import("gifenc")
  return loaded as GifencModule
}

export const frameFileName = (index: number): string =>
  `frame-${String(index + 1).padStart(3, "0")}.png`

export const zipPngEntries = async (
  entries: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>,
  name: string,
): Promise<File> => {
  const bytes = await zipAtLevel(entries, 6)
  return new File([blobPartOf(bytes)], name, { type: "application/zip" })
}

export interface GifDecodeOptions {
  readonly signal?: AbortSignal
  readonly progress?: (fraction: number) => void
}

export const decodeGifFrames = async (
  file: File,
  maxFrames: number,
  options: GifDecodeOptions = {},
): Promise<GifFrameEntries> => {
  const { signal, progress } = options
  checkAbort(signal)
  if (typeof ImageDecoder === "undefined") {
    return decodeFirstGifFrame(file, signal)
  }
  const supported = await ImageDecoder.isTypeSupported("image/gif").catch(() => false)
  if (!supported || signal?.aborted === true) return decodeFirstGifFrame(file, signal)

  let decoder: ImageDecoder
  try {
    decoder = new ImageDecoder({
      data: await file.arrayBuffer(),
      type: "image/gif",
      preferAnimation: true,
    })
  } catch {
    return decodeFirstGifFrame(file, signal)
  }
  try {
    await decoder.tracks.ready
    checkAbort(signal)
    const track = decoder.tracks.selectedTrack
    if (track === null) {
      return mediaInputError(`${file.name} has no decodable GIF frames.`)
    }
    if (track.frameCount === 0) {
      return mediaInputError(`${file.name} has no decodable GIF frames.`)
    }
    const total = track.frameCount
    const count = Math.min(total, maxFrames)
    const entries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
    let width = 0
    let height = 0
    for (let index = 0; index < count; index += 1) {
      checkAbort(signal)
      const decoded = await decoder.decode({ frameIndex: index, completeFramesOnly: true })
      const frame = decoded.image
      try {
        width = Math.max(width, frame.displayWidth)
        height = Math.max(height, frame.displayHeight)
        const canvas = createCanvas(frame.displayWidth, frame.displayHeight)
        const context = context2d(canvas)
        context.drawImage(frame, 0, 0)
        entries.push({ name: frameFileName(index), bytes: await pngBytes(canvas) })
      } finally {
        frame.close()
      }
      progress?.((index + 1) / count)
    }
    return { entries, width, height, total, fallback: false }
  } finally {
    decoder.close()
  }
}

const decodeFirstGifFrame = async (file: File, signal?: AbortSignal): Promise<GifFrameEntries> => {
  checkAbort(signal)
  let source: CanvasImageSource | undefined
  let close: () => void = () => undefined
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
        element.onerror = () =>
          reject(new MediaInputError(`Could not read ${file.name} as an image.`))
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
    checkAbort(signal)
    if (width < 1 || height < 1) mediaInputError(`${file.name} has no visible frames.`)
    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.drawImage(source, 0, 0)
    return {
      entries: [{ name: frameFileName(0), bytes: await pngBytes(canvas) }],
      width,
      height,
      total: 1,
      fallback: true,
    }
  } finally {
    close()
  }
}
