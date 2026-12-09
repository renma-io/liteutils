/** The public source repository. Links only; no request is made from the page. */
export const REPO_URL = "https://github.com/renma-io/liteutils"
export const ISSUES_URL = `${REPO_URL}/issues`

/** A new-issue link whose title already names the tool the report is about. */
export const toolIssueUrl = (toolName: string): string =>
  `${REPO_URL}/issues/new?title=${encodeURIComponent(`[${toolName}] `)}`
