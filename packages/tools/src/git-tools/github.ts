/**
 * Offline GitHub URL parser.
 *
 * Nothing here calls GitHub. The URL structure alone supplies the owner,
 * repository, ref, path and resource type, and the useful raw, clone, patch and
 * archive links are composed from those parts.
 */

export type GithubResourceType =
  | "Repository"
  | "File"
  | "Directory"
  | "Issue"
  | "Pull request"
  | "Commit"
  | "Release"
  | "Compare"
  | "Wiki"
  | "Actions"
  | "Page"
  | "Gist"

export interface GithubLink {
  readonly label: string
  readonly url: string
}

export interface GithubResource {
  readonly type: GithubResourceType
  readonly owner: string
  readonly repo: string
  readonly ref?: string
  readonly path?: string
  readonly number?: number
  readonly original: string
  readonly summary: string
  readonly links: ReadonlyArray<GithubLink>
}

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/u
const REPO_PATTERN = /^[A-Za-z0-9._-]+$/u
const NUMBER_PATTERN = /^\d+$/u
const SCP_PATTERN = /^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/u
const SSH_PATTERN = /^ssh:\/\/git@github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/u

const decodeSegment = (segment: string): string => {
  try {
    return decodeURIComponent(segment)
  } catch {
    throw new Error(`The URL contains an invalid percent-encoded path segment "${segment}".`)
  }
}

const validateOwner = (owner: string): string => {
  if (!OWNER_PATTERN.test(owner)) {
    throw new Error(`"${owner}" is not a valid GitHub owner name.`)
  }
  return owner
}

const validateRepo = (raw: string): string => {
  const repo = raw.replace(/\.git$/u, "")
  if (repo.length === 0 || repo === "." || repo === ".." || !REPO_PATTERN.test(repo)) {
    throw new Error(`"${raw}" is not a valid GitHub repository name.`)
  }
  return repo
}

const parseNumber = (raw: string | undefined, label: string): number => {
  if (raw === undefined || !NUMBER_PATTERN.test(raw)) {
    throw new Error(`A ${label} URL needs a positive number after it.`)
  }
  const number = Number(raw)
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`The ${label} number "${raw}" is not a positive integer.`)
  }
  return number
}

const baseLinks = (owner: string, repo: string): Array<GithubLink> => {
  const repository = `https://github.com/${owner}/${repo}`
  return [
    { label: "Repository", url: repository },
    { label: "Clone (HTTPS)", url: `${repository}.git` },
    { label: "Clone (SSH)", url: `git@github.com:${owner}/${repo}.git` },
  ]
}

const withPathLinks = (
  links: Array<GithubLink>,
  owner: string,
  repo: string,
  ref: string | undefined,
  path: string | undefined,
  type: GithubResourceType,
): Array<GithubLink> => {
  if (type === "File" && ref !== undefined && path !== undefined) {
    links.push({
      label: "Raw file",
      url: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`,
    })
  }
  if (ref !== undefined) {
    links.push({
      label: "Archive ZIP",
      url: `https://github.com/${owner}/${repo}/archive/${ref}.zip`,
    })
  }
  return links
}

const result = (
  base: Omit<GithubResource, "summary" | "links"> & {
    readonly links: Array<GithubLink>
  },
): GithubResource => {
  const repository = `${base.owner}/${base.repo}`
  let summary = repository
  switch (base.type) {
    case "Issue":
    case "Pull request":
      summary = `${repository}#${base.number ?? ""}`
      break
    case "File":
      summary = `${repository}@${base.ref ?? ""}/${base.path ?? ""}`
      break
    case "Directory":
      summary =
        base.path === undefined
          ? `${repository}@${base.ref ?? ""}`
          : `${repository}@${base.ref ?? ""}/${base.path}`
      break
    case "Gist":
      summary = `gist:${repository}`
      break
    default:
      if (base.ref !== undefined) summary = `${repository}@${base.ref}`
      break
  }
  const { links, ...rest } = base
  return { ...rest, summary, links }
}

const parseGist = (url: URL, segments: ReadonlyArray<string>): GithubResource => {
  const owner = validateOwner(segments[0] ?? "")
  const repo = validateRepo(segments[1] ?? "")
  const gist = `https://gist.github.com/${owner}/${repo}`
  return result({
    type: "Gist",
    owner,
    repo,
    original: url.href,
    links: [
      { label: "Gist", url: gist },
      { label: "Clone (HTTPS)", url: `${gist}.git` },
      { label: "Clone (SSH)", url: `git@gist.github.com:${repo}.git` },
    ],
  })
}

const parseRaw = (url: URL, segments: ReadonlyArray<string>): GithubResource => {
  if (segments.length < 4) {
    throw new Error("A raw.githubusercontent.com URL needs owner, repository, ref and file path.")
  }
  const owner = validateOwner(segments[0] ?? "")
  const repo = validateRepo(segments[1] ?? "")
  const ref = segments[2] ?? ""
  const path = segments.slice(3).join("/")
  if (ref.length === 0 || path.length === 0) {
    throw new Error("A raw.githubusercontent.com URL needs a ref and a file path.")
  }
  return result({
    type: "File",
    owner,
    repo,
    ref,
    path,
    original: url.href,
    links: withPathLinks(baseLinks(owner, repo), owner, repo, ref, path, "File"),
  })
}

const parseRepository = (url: URL, segments: ReadonlyArray<string>): GithubResource => {
  if (segments.length < 2) {
    throw new Error("A GitHub repository URL needs an owner and a repository name.")
  }
  const owner = validateOwner(segments[0] ?? "")
  const repo = validateRepo(segments[1] ?? "")
  const extra = segments.slice(2)
  const command = extra[0]
  if (command === undefined) {
    return result({
      type: "Repository",
      owner,
      repo,
      original: url.href,
      links: baseLinks(owner, repo),
    })
  }

  if (command === "issues" || command === "pull" || command === "pulls") {
    const type: GithubResourceType = command === "issues" ? "Issue" : "Pull request"
    const number = parseNumber(extra[1], type === "Issue" ? "issue" : "pull request")
    const links = baseLinks(owner, repo)
    if (type === "Pull request") {
      links.push({
        label: "Patch file",
        url: `https://github.com/${owner}/${repo}/pull/${number}.patch`,
      })
    }
    return result({ type, owner, repo, number, original: url.href, links })
  }

  if (command === "commit") {
    const ref = extra[1]
    if (ref === undefined) throw new Error("A /commit/ URL needs a commit SHA.")
    return result({
      type: "Commit",
      owner,
      repo,
      ref,
      original: url.href,
      links: baseLinks(owner, repo),
    })
  }

  if (command === "releases" && extra[1] === "tag") {
    const ref = extra.slice(2).join("/")
    if (ref.length === 0) throw new Error("A release tag URL needs a tag after /releases/tag/.")
    return result({
      type: "Release",
      owner,
      repo,
      ref,
      original: url.href,
      links: withPathLinks(baseLinks(owner, repo), owner, repo, ref, undefined, "Release"),
    })
  }

  if (command === "tree" || command === "blob" || command === "raw") {
    const ref = extra[1]
    if (ref === undefined) {
      throw new Error(`A /${command}/ URL needs a branch, tag or commit after it.`)
    }
    const path = extra.slice(2).join("/")
    if (command !== "tree" && path.length === 0) {
      throw new Error(`A /${command}/ URL needs a file path after the ref.`)
    }
    const type: GithubResourceType = command === "tree" ? "Directory" : "File"
    return result({
      type,
      owner,
      repo,
      ref,
      ...(path.length === 0 ? {} : { path }),
      original: url.href,
      links: withPathLinks(
        baseLinks(owner, repo),
        owner,
        repo,
        ref,
        path.length === 0 ? undefined : path,
        type,
      ),
    })
  }

  if (command === "compare") {
    const ref = extra.slice(1).join("/")
    if (ref.length === 0) throw new Error("A /compare/ URL needs a range after it.")
    return result({
      type: "Compare",
      owner,
      repo,
      ref,
      original: url.href,
      links: baseLinks(owner, repo),
    })
  }

  const type: GithubResourceType =
    command === "wiki" ? "Wiki" : command === "actions" ? "Actions" : "Page"
  const path = extra.slice(1).join("/")
  return result({
    type,
    owner,
    repo,
    ...(path.length === 0 ? {} : { path }),
    original: url.href,
    links: baseLinks(owner, repo),
  })
}

export const parseGithubUrl = (raw: string): GithubResource => {
  const text = raw.trim()
  if (text.length === 0) throw new Error("Paste a GitHub URL to parse.")
  const scp = SCP_PATTERN.exec(text)
  if (scp !== null) {
    const owner = validateOwner(scp[1] ?? "")
    const repo = validateRepo(scp[2] ?? "")
    return result({
      type: "Repository",
      owner,
      repo,
      original: text,
      links: baseLinks(owner, repo),
    })
  }
  const ssh = SSH_PATTERN.exec(text)
  if (ssh !== null) {
    const owner = validateOwner(ssh[1] ?? "")
    const repo = validateRepo(ssh[2] ?? "")
    return result({
      type: "Repository",
      owner,
      repo,
      original: text,
      links: baseLinks(owner, repo),
    })
  }

  const prepared =
    /^(?:www\.)?github\.com\//u.test(text) || text.startsWith("gist.github.com/")
      ? `https://${text}`
      : text
  let url: URL
  try {
    url = new URL(prepared)
  } catch {
    throw new Error("That is not a URL. Try https://github.com/owner/repository.")
  }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("GitHub URLs must use http or https, or the git@github.com SSH form.")
  }
  const segments = url.pathname
    .split("/")
    .filter((segment) => segment.length > 0)
    .map(decodeSegment)
  if (host === "gist.github.com") return parseGist(url, segments)
  if (host === "raw.githubusercontent.com") return parseRaw(url, segments)
  if (host !== "github.com" && host !== "www.github.com") {
    throw new Error(`"${url.hostname}" is not a GitHub host; only github.com URLs are parsed.`)
  }
  return parseRepository(url, segments)
}
