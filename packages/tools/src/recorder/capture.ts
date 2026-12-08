import { fmt } from "@liteutils/toolkit"
import { MediaInputError } from "../_shared/media.ts"
import { qualityProfile, supportedMime } from "../_shared/video.ts"

/**
 * Screen, webcam and still capture stay in the tab. The browser's own media
 * stack does the encoding: no dependency, no network and no synthetic fallback
 * when a permission is denied. The workspace surfaces each failure as a plain
 * message instead of an empty result.
 */

const VIDEO_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
] as const

export type RecorderMode = "screen" | "webcam" | "photo"

export interface StartedRecording {
  readonly mime: string
  readonly extension: string
  readonly hasAudio: boolean
}

export interface RecordedVideo {
  readonly file: File
  readonly mime: string
  readonly extension: string
  readonly seconds: number
  readonly hasAudio: boolean
}

export interface CapturedPhoto {
  readonly file: File
  readonly mime: string
  readonly extension: string
  readonly width: number
  readonly height: number
}

interface Session {
  readonly stream: MediaStream
  readonly recorder?: MediaRecorder
  readonly chunks: Blob[]
  readonly mime: string
  readonly startedAt: number
  readonly stopped?: Promise<Blob>
  readonly video?: HTMLVideoElement
}

let active: Session | null = null

export const videoExtension = (mime: string): string =>
  mime.startsWith("video/mp4") ? "mp4" : "webm"

export const photoExtension = (format: string): string => (format === "jpeg" ? "jpg" : "png")

export const photoMime = (format: string): string =>
  format === "jpeg" ? "image/jpeg" : "image/png"

const stopTracks = (stream: MediaStream): void => {
  for (const track of stream.getTracks()) track.stop()
}

export const stopActive = (): void => {
  const session = active
  active = null
  if (session === undefined || session === null) return
  if (session.recorder !== undefined && session.recorder.state !== "inactive") {
    try {
      session.recorder.stop()
    } catch {
      // The recorder may already have stopped itself.
    }
  }
  if (session.video !== undefined) {
    session.video.pause()
    session.video.srcObject = null
  }
  stopTracks(session.stream)
}

const permissionMessage = (cause: unknown, source: "screen" | "camera"): MediaInputError => {
  const name = cause instanceof DOMException ? cause.name : ""
  if (name === "NotAllowedError" || name === "SecurityError" || name === "AbortError") {
    return new MediaInputError(
      source === "screen"
        ? "Screen sharing was cancelled or blocked. Allow this tab to capture the screen and press Start again."
        : "Camera access was blocked. Allow the camera in the site controls and press Start again.",
    )
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return new MediaInputError(
      source === "screen"
        ? "No screen or window was available to capture. Press Start and choose one."
        : "No camera was found. Connect one and press Start again.",
    )
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return new MediaInputError(
      source === "screen"
        ? "The screen could not be captured. Close other capture apps and press Start again."
        : "The camera is busy in another app. Close it and press Start again.",
    )
  }
  if (name === "NotSupportedError") {
    return new MediaInputError(
      source === "screen"
        ? "This browser cannot capture a screen here. Try a current Chrome, Edge or Firefox over HTTPS."
        : "This browser cannot open a camera here. Try a current Chrome, Edge or Firefox over HTTPS.",
    )
  }
  return new MediaInputError(
    source === "screen"
      ? "The screen could not be captured. Check the browser's screen-sharing permission and try again."
      : "The camera could not start. Check the system camera and try again.",
  )
}

const requireMediaDevices = (): MediaDevices => {
  if (typeof navigator === "undefined" || navigator.mediaDevices === undefined) {
    throw new MediaInputError(
      "This browser does not expose a camera or screen here. Open the page over HTTPS and allow media access.",
    )
  }
  return navigator.mediaDevices
}

const openStream = async (mode: "screen" | "webcam", audio: boolean): Promise<MediaStream> => {
  const mediaDevices = requireMediaDevices()
  if (mode === "screen") {
    if (typeof mediaDevices.getDisplayMedia !== "function") {
      throw new MediaInputError(
        "This browser has no screen capture. Try a current Chrome, Edge or Firefox over HTTPS.",
      )
    }
    try {
      return await mediaDevices.getDisplayMedia({ video: true, audio })
    } catch (cause) {
      // Some desktop pickers reject an audio request outright. Retry video-only
      // rather than losing the whole capture over a missing system-audio track.
      if (audio) {
        try {
          return await mediaDevices.getDisplayMedia({ video: true })
        } catch (retryCause) {
          throw permissionMessage(retryCause, "screen")
        }
      }
      throw permissionMessage(cause, "screen")
    }
  }
  try {
    return await mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      audio,
    })
  } catch (cause) {
    if (audio) {
      try {
        return await mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        })
      } catch (retryCause) {
        throw permissionMessage(retryCause, "camera")
      }
    }
    throw permissionMessage(cause, "camera")
  }
}

export const startRecording = async (
  mode: "screen" | "webcam",
  options: { readonly audio: boolean; readonly quality: string },
): Promise<StartedRecording> => {
  stopActive()
  if (typeof MediaRecorder === "undefined") {
    throw new MediaInputError(
      "This browser has no MediaRecorder, so it cannot record video. Try a current Chrome, Edge, Firefox or Safari.",
    )
  }
  const stream = await openStream(mode, options.audio)
  if (stream.getVideoTracks().length === 0) {
    stopTracks(stream)
    throw new MediaInputError(
      mode === "screen"
        ? "The chosen surface had no video track. Press Start and choose a screen or window."
        : "The camera did not provide a video track. Check the camera and try again.",
    )
  }
  const mime = supportedMime(VIDEO_CANDIDATES)
  const extension = mime === undefined ? "" : videoExtension(mime)
  if (mime === undefined) {
    stopTracks(stream)
    throw new MediaInputError(
      "This browser cannot record a video format it can also save. Try a current Chrome, Edge or Firefox.",
    )
  }
  const baseMime = mime.split(";")[0] ?? mime
  const chunks: Array<Blob> = []
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: qualityProfile(options.quality).pixelFactor * 8_000_000,
      audioBitsPerSecond: qualityProfile(options.quality).audioBits,
    })
  } catch {
    stopTracks(stream)
    throw new MediaInputError(
      "The browser could not start its video recorder. Try a lower quality or another browser.",
    )
  }
  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onstop = () => resolve(new Blob(chunks, { type: baseMime }))
    recorder.onerror = () => {
      reject(
        new MediaInputError(
          "The recording stopped before it finished. Check the source and press Start again.",
        ),
      )
    }
  })
  recorder.start(250)
  active = {
    stream,
    recorder,
    chunks,
    mime: baseMime,
    startedAt: typeof performance === "undefined" ? Date.now() : performance.now(),
    stopped,
  }
  return { mime: baseMime, extension, hasAudio: stream.getAudioTracks().length > 0 }
}

export const stopRecording = async (): Promise<RecordedVideo> => {
  const session = active
  if (session === undefined || session === null || session.recorder === undefined) {
    throw new MediaInputError("Start a recording before stopping it.")
  }
  active = null
  if (session.recorder.state !== "inactive") session.recorder.stop()
  let blob: Blob
  try {
    blob = await (session.stopped ?? Promise.reject(new Error("missing stop promise")))
  } finally {
    stopTracks(session.stream)
  }
  if (blob.size === 0) {
    throw new MediaInputError(
      "The recording produced an empty file. Check that the source was visible and try again.",
    )
  }
  const now = typeof performance === "undefined" ? Date.now() : performance.now()
  const seconds = Math.max(0, (now - session.startedAt) / 1_000)
  const extension = videoExtension(session.mime)
  return {
    file: new File([blob], `recording.${extension}`, { type: session.mime }),
    mime: session.mime,
    extension,
    seconds,
    hasAudio: session.stream.getAudioTracks().length > 0,
  }
}

const waitForFrame = async (video: HTMLVideoElement): Promise<void> => {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) return
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup()
      reject(
        new MediaInputError(
          "The camera did not produce a frame in time. Check the camera and press Start again.",
        ),
      )
    }, 5_000)
    const cleanup = (): void => {
      window.clearTimeout(timer)
      video.removeEventListener("loadeddata", onLoaded)
      video.removeEventListener("playing", onLoaded)
    }
    const onLoaded = (): void => {
      if (video.videoWidth < 1) return
      cleanup()
      resolve()
    }
    video.addEventListener("loadeddata", onLoaded)
    video.addEventListener("playing", onLoaded)
  })
}

export const startCamera = async (options: { readonly audio: boolean }): Promise<void> => {
  stopActive()
  const stream = await openStream("webcam", options.audio)
  if (stream.getVideoTracks().length === 0) {
    stopTracks(stream)
    throw new MediaInputError(
      "The camera did not provide a video track. Check the camera and try again.",
    )
  }
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  try {
    await video.play()
    await waitForFrame(video)
  } catch (cause) {
    stopTracks(stream)
    if (cause instanceof MediaInputError) throw cause
    throw new MediaInputError(
      "The camera preview could not start. Check the camera and press Start again.",
    )
  }
  active = {
    stream,
    chunks: [],
    mime: "image/png",
    startedAt: typeof performance === "undefined" ? Date.now() : performance.now(),
    video,
  }
}

export const capturePhoto = async (options: {
  readonly format: string
  readonly mirror: boolean
}): Promise<CapturedPhoto> => {
  const session = active
  if (session === undefined || session === null || session.video === undefined) {
    throw new MediaInputError("Start the camera before taking a photo.")
  }
  const video = session.video
  try {
    await waitForFrame(video)
    const width = video.videoWidth
    const height = video.videoHeight
    if (width < 1 || height < 1) {
      throw new MediaInputError("The camera frame is empty. Check the camera and try again.")
    }
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (context === null) {
      throw new MediaInputError("This browser cannot draw the camera frame. Try another browser.")
    }
    if (options.mirror) {
      context.translate(width, 0)
      context.scale(-1, 1)
    }
    context.drawImage(video, 0, 0, width, height)
    const mime = photoMime(options.format)
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, mime, options.format === "jpeg" ? 0.92 : undefined)
    })
    if (blob === null) {
      throw new MediaInputError(
        `This browser could not encode the ${options.format.toUpperCase()} photo. Choose the other format.`,
      )
    }
    const extension = photoExtension(options.format)
    return {
      file: new File([blob], `photo.${extension}`, { type: mime }),
      mime,
      extension,
      width,
      height,
    }
  } finally {
    stopActive()
  }
}

/** Attach the active stream to the workspace preview element, once per render. */
export const attachPreview = (find: () => HTMLVideoElement | null): void => {
  if (active === null) return
  const element = find()
  if (element === null) return
  if (element.srcObject !== active.stream) {
    element.srcObject = active.stream
    element.muted = true
    void element.play().catch(() => undefined)
  }
}

export const videoReceipt = (recording: RecordedVideo, mode: "screen" | "webcam"): string =>
  [
    `Recorded ${recording.seconds.toFixed(1)} s from the ${mode === "screen" ? "screen" : "webcam"}.`,
    `Format: ${recording.extension.toUpperCase()}${recording.hasAudio ? " with audio" : " without audio"}`,
    `Output: ${recording.file.name} (${fmt.bytes(recording.file.size)})`,
    "The recording stayed in memory until this download. Nothing was uploaded.",
  ].join("\n")

export const photoReceipt = (photo: CapturedPhoto): string =>
  [
    `Took a ${photo.width} × ${photo.height} px photo from the webcam.`,
    `Format: ${photo.extension.toUpperCase()}`,
    `Output: ${photo.file.name} (${fmt.bytes(photo.file.size)})`,
    "The photo stayed in memory until this download. Nothing was uploaded.",
  ].join("\n")
