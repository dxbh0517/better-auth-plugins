/**
 * AniList provider for Better Auth's generic OAuth plugin.
 *
 * AniList differs from a standard OAuth2 provider in three ways, all handled here:
 * - Its token endpoint (Laravel Passport) wants a JSON body, not form data.
 * - It has no userinfo endpoint. The profile comes from the GraphQL `Viewer` query.
 * - It never shares an email. Better Auth keys users by email, so each user gets a
 *   synthetic, non-deliverable address such as `anilist-123@users.anilist.invalid`
 *   (RFC 2606 reserves `.invalid`).
 */
import type { BaseOAuthProviderOptions, GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins/generic-oauth"

export const ANILIST_AUTHORIZE_URL = "https://anilist.co/api/v2/oauth/authorize"
export const ANILIST_TOKEN_URL = "https://anilist.co/api/v2/oauth/token"
export const ANILIST_GRAPHQL_URL = "https://graphql.anilist.co"
export const DEFAULT_EMAIL_DOMAIN = "users.anilist.invalid"

/** The fields of AniList's `Viewer` that this provider requests. */
export interface AniListViewer {
  id: number
  name: string
  siteUrl: string | null
  avatar: { large: string | null; medium: string | null } | null
  bannerImage: string | null
  options: { titleLanguage: string | null; displayAdultContent: boolean | null } | null
}

/** What `getUserInfo` returns: Better Auth's fields plus the raw viewer under `anilist`. */
export type AniListUserInfo = GenericOAuthUserInfo & {
  id: string
  name: string
  email: string
  emailVerified: false
  image?: string
  anilist: AniListViewer
}

export interface AniListOptions extends Omit<BaseOAuthProviderOptions, "scopes" | "tokenEndpointAuth"> {
  /**
   * Domain for the synthetic email address. Use one you own or a `.invalid` name.
   * @default "users.anilist.invalid"
   */
  emailDomain?: string
  /** Map the AniList profile to your user fields (for example `additionalFields`). */
  mapProfileToUser?: GenericOAuthConfig["mapProfileToUser"]
  /** Called with the full viewer after each sign-in, for example to sync preferences. */
  onViewer?: (viewer: AniListViewer) => void | Promise<void>
  /** Custom fetch, for tests or proxies. */
  fetch?: typeof fetch
}

const VIEWER_QUERY = /* GraphQL */ `
  query BetterAuthAniListViewer {
    Viewer {
      id
      name
      siteUrl
      avatar { large medium }
      bannerImage
      options { titleLanguage displayAdultContent }
    }
  }
`

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** The synthetic email for an AniList user id. */
export function anilistEmail(anilistId: number | string, domain: string = DEFAULT_EMAIL_DOMAIN): string {
  return `anilist-${anilistId}@${domain}`.toLowerCase()
}

/** The AniList user id from a synthetic email, or null if the email is not one. */
export function anilistIdFromEmail(email: string | null | undefined, domain: string = DEFAULT_EMAIL_DOMAIN): number | null {
  if (!email) return null
  const match = email.toLowerCase().match(new RegExp(`^anilist-(\\d{1,12})@${escapeRegExp(domain.toLowerCase())}$`))
  return match ? Number(match[1]) : null
}

/** Fetches the signed-in user's profile with an AniList access token. */
export async function fetchAniListViewer(accessToken: string, f: typeof fetch = fetch): Promise<AniListViewer> {
  const res = await f(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ query: VIEWER_QUERY }),
  })
  const json = (await res.json().catch(() => null)) as { data?: { Viewer?: AniListViewer }; errors?: { message: string }[] } | null
  const viewer = json?.data?.Viewer
  if (!res.ok || !viewer) {
    const reason = json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`
    throw new Error(`AniList Viewer query failed: ${reason}`)
  }
  return viewer
}

/**
 * AniList OAuth provider config for `genericOAuth`.
 *
 * Register `{baseURL}{basePath}/callback/anilist` (by default
 * `https://your.app/api/auth/callback/anilist`) as the redirect URL of your
 * AniList API client at https://anilist.co/settings/developer, or pass `redirectURI`.
 *
 * @example
 * ```ts
 * import { betterAuth } from "better-auth"
 * import { genericOAuth } from "better-auth/plugins/generic-oauth"
 * import { anilist } from "better-auth-anilist"
 *
 * export const auth = betterAuth({
 *   plugins: [
 *     genericOAuth({
 *       config: [anilist({ clientId: process.env.ANILIST_CLIENT_ID!, clientSecret: process.env.ANILIST_CLIENT_SECRET! })],
 *     }),
 *   ],
 * })
 * ```
 */
export function anilist(options: AniListOptions): GenericOAuthConfig<"anilist"> {
  const f = options.fetch ?? fetch
  const domain = options.emailDomain ?? DEFAULT_EMAIL_DOMAIN

  return {
    providerId: "anilist",
    accountSubject: ({ profile }) => String(profile.id ?? ""),
    authorizationUrl: ANILIST_AUTHORIZE_URL,
    tokenUrl: ANILIST_TOKEN_URL,
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    // AniList has no scopes.
    scopes: [],
    redirectURI: options.redirectURI,
    endSessionEndpoint: options.endSessionEndpoint,
    postLogoutRedirectURI: options.postLogoutRedirectURI,
    disableProviderLogout: options.disableProviderLogout,
    pkce: options.pkce ?? true,
    disableImplicitSignUp: options.disableImplicitSignUp,
    disableSignUp: options.disableSignUp,
    overrideUserInfo: options.overrideUserInfo ?? true,
    mapProfileToUser: options.mapProfileToUser,

    getToken: async ({ code, redirectURI, codeVerifier }) => {
      const res = await f(ANILIST_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          client_id: options.clientId,
          client_secret: options.clientSecret,
          redirect_uri: options.redirectURI ?? redirectURI,
          code,
          ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        access_token?: string
        token_type?: string
        expires_in?: number
      } | null
      if (!res.ok || !json?.access_token) throw new Error(`AniList token exchange failed (HTTP ${res.status})`)
      return {
        accessToken: json.access_token,
        tokenType: json.token_type ?? "Bearer",
        // AniList tokens last a year and there is no refresh token.
        accessTokenExpiresAt: json.expires_in ? new Date(Date.now() + json.expires_in * 1000) : undefined,
      }
    },

    getUserInfo: async (tokens): Promise<AniListUserInfo | null> => {
      if (!tokens.accessToken) return null
      const viewer = await fetchAniListViewer(tokens.accessToken, f)
      await options.onViewer?.(viewer)
      return {
        id: String(viewer.id),
        name: viewer.name,
        email: anilistEmail(viewer.id, domain),
        emailVerified: false,
        image: viewer.avatar?.large ?? viewer.avatar?.medium ?? undefined,
        anilist: viewer,
      }
    },
  }
}
