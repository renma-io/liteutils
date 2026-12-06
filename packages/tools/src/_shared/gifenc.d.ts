/**
 * gifenc 1.0.3 ships untyped JavaScript. This shim covers the small surface
 * the GIF jobs use and keeps `skipLibCheck` from hiding nothing else.
 */
declare module "gifenc" {
  export interface GifEncoderOptions {
    readonly initialCapacity?: number
    readonly auto?: boolean
  }

  export interface GifFrameOptions {
    readonly palette?: ReadonlyArray<ReadonlyArray<number>>
    readonly delay?: number
    readonly repeat?: number
    readonly transparent?: boolean
    readonly transparentIndex?: number
    readonly colorDepth?: number
    readonly dispose?: number
  }

  export interface GifEncoderInstance {
    writeFrame: (
      index: Uint8Array,
      width: number,
      height: number,
      options?: GifFrameOptions,
    ) => void
    finish: () => void
    bytes: () => Uint8Array
    reset: () => void
  }

  export const GIFEncoder: (options?: GifEncoderOptions) => GifEncoderInstance

  export const quantize: (
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: {
      readonly format?: "rgb565" | "rgb444" | "rgba4444"
      readonly clearAlpha?: boolean
      readonly clearAlphaColor?: number
      readonly clearAlphaThreshold?: number
      readonly oneBitAlpha?: boolean | number
      readonly useSqrt?: boolean
    },
  ) => ReadonlyArray<ReadonlyArray<number>>

  export const applyPalette: (
    rgba: Uint8Array | Uint8ClampedArray,
    palette: ReadonlyArray<ReadonlyArray<number>>,
    format?: "rgb565" | "rgb444" | "rgba4444",
  ) => Uint8Array
}
