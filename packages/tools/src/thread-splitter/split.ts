/**
 * Split a social thread into posts no longer than the platform limit. The
 * numbering suffix is reserved before packing, so a post never grows past the
 * limit just because it was numbered.
 */

export type ThreadNumbering = "none" | "fraction" | "dot"

export interface ThreadOptions {
  readonly limit: number
  readonly numbering: ThreadNumbering
  readonly breakWords: boolean
}

export interface ThreadResult {
  readonly posts: ReadonlyArray<string>
  readonly words: number
  readonly longest: number
}

const codePointLength = (value: string): number => Array.from(value).length

export const splitThread = (text: string, options: ThreadOptions): ThreadResult => {
  if (!Number.isFinite(options.limit) || options.limit < 1) {
    throw new Error("The post limit must be at least one character.")
  }
  const normalized = text.replaceAll("\r\n", "\n").replaceAll("\r", "\n").trim()
  if (normalized.length === 0) return { posts: [], words: 0, longest: 0 }
  const words = normalized.split(/\s+/u).filter((word) => word.length > 0)
  const reserve = options.numbering === "none" ? 0 : 12
  const capacity = Math.max(1, options.limit - reserve)
  const posts: Array<string> = []
  let current: Array<string> = []
  let currentLength = 0

  const flush = (): void => {
    if (current.length > 0) {
      posts.push(current.join(" "))
      current = []
      currentLength = 0
    }
  }

  for (const word of words) {
    if (options.breakWords && codePointLength(word) > capacity) {
      flush()
      const characters = Array.from(word)
      for (let index = 0; index < characters.length; index += capacity) {
        posts.push(characters.slice(index, index + capacity).join(""))
      }
      continue
    }
    if (current.length === 0) {
      current = [word]
      currentLength = codePointLength(word)
      continue
    }
    const nextLength = currentLength + 1 + codePointLength(word)
    if (nextLength <= capacity) {
      current.push(word)
      currentLength = nextLength
    } else {
      flush()
      current = [word]
      currentLength = codePointLength(word)
    }
  }
  flush()

  const count = posts.length
  const numbered =
    options.numbering === "none"
      ? posts
      : posts.map((post, index) =>
          options.numbering === "fraction"
            ? `${post} ${index + 1}/${count}`
            : `${index + 1}. ${post}`,
        )
  return {
    posts: numbered,
    words: words.length,
    longest: numbered.reduce((longest, post) => Math.max(longest, codePointLength(post)), 0),
  }
}
