/** Social canvas sizes and the square/rectangular fit used by the resizer. */

export interface SocialSize {
  readonly width: number
  readonly height: number
  readonly label: string
}

export const SOCIAL_SIZES: Readonly<Record<string, SocialSize>> = {
  "instagram-square": { width: 1080, height: 1080, label: "Instagram square" },
  "instagram-portrait": { width: 1080, height: 1350, label: "Instagram portrait" },
  "instagram-story": { width: 1080, height: 1920, label: "Instagram story" },
  "x-post": { width: 1600, height: 900, label: "X post" },
  "linkedin-post": { width: 1200, height: 627, label: "LinkedIn post" },
  "facebook-cover": { width: 820, height: 312, label: "Facebook cover" },
}

export const targetSize = (
  platform: string,
  customWidth: number,
  customHeight: number,
): { readonly width: number; readonly height: number; readonly label: string } => {
  if (platform === "custom") {
    return {
      width: Math.round(customWidth),
      height: Math.round(customHeight),
      label: "Custom",
    }
  }
  const preset = SOCIAL_SIZES[platform]
  if (preset === undefined) {
    throw new Error("Choose a supported social size.")
  }
  return preset
}

export interface FitRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const fitRect = (
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
  fit: "cover" | "contain",
): FitRect => {
  if (sourceWidth <= 0 || sourceHeight <= 0 || width <= 0 || height <= 0) {
    throw new Error("The image and the output size must be positive.")
  }
  const scale =
    fit === "cover"
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight)
  const drawWidth = sourceWidth * scale
  const drawHeight = sourceHeight * scale
  return {
    x: (width - drawWidth) / 2,
    y: (height - drawHeight) / 2,
    width: drawWidth,
    height: drawHeight,
  }
}
