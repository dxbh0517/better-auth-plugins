/** Minimal Plunk transactional email client (https://www.useplunk.com). */

export const DEFAULT_PLUNK_API_URL = "https://next-api.useplunk.com"

export interface PlunkConfig {
  /** Plunk secret key (starts with `sk_`). */
  apiKey: string
  /** Sender address. Its domain must be verified in Plunk. */
  from: string
  /** Sender display name. */
  name?: string
  /** Base URL, for self-hosted Plunk. @default "https://next-api.useplunk.com" */
  baseUrl?: string
  /** Custom fetch, for tests or proxies. */
  fetch?: typeof fetch
}

export interface PlunkMessage {
  to: string
  subject: string
  html: string
  from?: string
  name?: string
}

export interface PlunkClient {
  send(message: PlunkMessage): Promise<void>
}

export class PlunkError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`Plunk send failed: HTTP ${status}${body ? ` ${body.slice(0, 300)}` : ""}`)
    this.name = "PlunkError"
  }
}

export function createPlunk(config: PlunkConfig): PlunkClient {
  if (!config.apiKey) throw new Error("createPlunk: apiKey is required")
  if (!config.from) throw new Error("createPlunk: from is required (Plunk rejects sends without a sender)")
  const base = (config.baseUrl ?? DEFAULT_PLUNK_API_URL).replace(/\/+$/, "")
  const f = config.fetch ?? fetch

  return {
    async send({ to, subject, html, from, name }) {
      const res = await f(`${base}/v1/send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          subject,
          body: html,
          from: from ?? config.from,
          ...((name ?? config.name) ? { name: name ?? config.name } : {}),
        }),
      })
      if (!res.ok) throw new PlunkError(res.status, await res.text().catch(() => ""))
    },
  }
}
