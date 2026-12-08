export const COLOR_SCHEMES = ["magma", "ice", "mono"] as const
export type ColorScheme = (typeof COLOR_SCHEMES)[number]

export interface SpectrogramOptions {
  readonly width: number
  readonly height: number
  readonly fftSize: number
  readonly sampleRate: number
  readonly maxFrequency: number
  readonly gainDb: number
  readonly scheme: ColorScheme
}

export interface Spectrogram {
  readonly width: number
  readonly height: number
  readonly fftSize: number
  readonly maxFrequency: number
  readonly pixels: Uint8ClampedArray<ArrayBuffer>
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const nextPowerOfTwo = (value: number): number => {
  let size = 1
  while (size < value) size <<= 1
  return size
}

/**
 * In-place iterative radix-2 FFT. Returns the magnitude of the first half of
 * the spectrum, normalised by the window length.
 */
export const fftMagnitudes = (input: Float32Array): Float64Array => {
  const size = nextPowerOfTwo(Math.max(2, input.length))
  const real = new Float64Array(size)
  const imaginary = new Float64Array(size)
  real.set(input.subarray(0, Math.min(input.length, size)))
  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1
    while ((reversed & bit) !== 0) {
      reversed ^= bit
      bit >>= 1
    }
    reversed ^= bit
    if (index < reversed) {
      const temp = real[index] ?? 0
      real[index] = real[reversed] ?? 0
      real[reversed] = temp
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length
    const cosine = Math.cos(angle)
    const sine = Math.sin(angle)
    for (let start = 0; start < size; start += length) {
      let wr = 1
      let wi = 0
      for (let offset = 0; offset < length / 2; offset += 1) {
        const even = start + offset
        const odd = even + length / 2
        const evenReal = real[even] ?? 0
        const evenImaginary = imaginary[even] ?? 0
        const oddReal = real[odd] ?? 0
        const oddImaginary = imaginary[odd] ?? 0
        const termReal = oddReal * wr - oddImaginary * wi
        const termImaginary = oddReal * wi + oddImaginary * wr
        real[even] = evenReal + termReal
        imaginary[even] = evenImaginary + termImaginary
        real[odd] = evenReal - termReal
        imaginary[odd] = evenImaginary - termImaginary
        const nextWr = wr * cosine - wi * sine
        wi = wr * sine + wi * cosine
        wr = nextWr
      }
    }
  }
  const magnitudes = new Float64Array(size / 2)
  for (let index = 0; index < size / 2; index += 1) {
    const r = real[index] ?? 0
    const i = imaginary[index] ?? 0
    magnitudes[index] = Math.sqrt(r * r + i * i) / size
  }
  return magnitudes
}

export const colorFor = (
  intensity: number,
  scheme: ColorScheme,
): readonly [number, number, number] => {
  const value = clamp(intensity, 0, 1)
  if (scheme === "mono") {
    const level = Math.round(value * 255)
    return [level, level, level]
  }
  if (scheme === "ice") {
    const red = Math.round(8 + value * 170)
    const green = Math.round(16 + value * 225)
    const blue = Math.round(40 + value * 215)
    return [red, green, blue]
  }
  const red = Math.round(8 + value ** 0.8 * 250)
  const green = Math.round(6 + value ** 1.6 * 190)
  const blue = Math.round(22 + Math.sin(value * Math.PI) * 120)
  return [red, green, blue]
}

const hann = (index: number, size: number): number =>
  0.5 - 0.5 * Math.cos((2 * Math.PI * index) / Math.max(1, size - 1))

/**
 * Time on x, frequency on y from high (top) to low (bottom), on a -90..0 dB
 * scale after the gain. The result is raw RGBA so the caller can `putImageData`.
 */
export const spectrogramPixels = (
  samples: Float32Array,
  options: SpectrogramOptions,
  signal?: AbortSignal,
): Spectrogram => {
  const width = Math.max(1, Math.round(options.width))
  const height = Math.max(1, Math.round(options.height))
  const fftSize = nextPowerOfTwo(Math.max(32, Math.round(options.fftSize)))
  const half = fftSize / 2
  const sampleRate = Math.max(1, options.sampleRate)
  const maxFrequency = clamp(options.maxFrequency, 1, sampleRate / 2)
  const pixels = new Uint8ClampedArray(new ArrayBuffer(width * height * 4))
  const window = new Float32Array(fftSize)
  for (let index = 0; index < fftSize; index += 1) window[index] = hann(index, fftSize)
  const frame = new Float32Array(fftSize)
  const length = samples.length
  for (let column = 0; column < width; column += 1) {
    if (column % 16 === 0 && signal?.aborted === true) {
      throw new DOMException("The job was cancelled.", "AbortError")
    }
    const centre = Math.floor((column / width) * length)
    const start = centre - Math.floor(fftSize / 2)
    for (let index = 0; index < fftSize; index += 1) {
      const source = start + index
      frame[index] =
        (source >= 0 && source < length ? (samples[source] ?? 0) : 0) * (window[index] ?? 0)
    }
    const magnitudes = fftMagnitudes(frame)
    for (let row = 0; row < height; row += 1) {
      const frequency = ((height - 1 - row) / Math.max(1, height - 1)) * maxFrequency
      const bin = clamp(Math.round((frequency / sampleRate) * fftSize), 0, half - 1)
      const magnitude = magnitudes[bin] ?? 0
      const db = 20 * Math.log10(Math.max(1e-12, magnitude)) + options.gainDb
      const intensity = clamp((db + 90) / 90, 0, 1)
      const [red, green, blue] = colorFor(intensity, options.scheme)
      const target = (row * width + column) * 4
      pixels[target] = red
      pixels[target + 1] = green
      pixels[target + 2] = blue
      pixels[target + 3] = 255
    }
  }
  return { width, height, fftSize, maxFrequency, pixels }
}
