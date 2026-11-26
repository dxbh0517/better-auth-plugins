import { describe, expect, it, vi } from "vitest"
import { ANILIST_GRAPHQL_URL, ANILIST_TOKEN_URL, anilist, anilistEmail, anilistIdFromEmail, type AniListViewer } from "./index"

const viewer: AniListViewer = {
  id: 5121,
  name: "Kuro",
  siteUrl: "https://anilist.co/user/Kuro",
  avatar: { large: "https://img/large.png", medium: "https://img/medium.png" },
  bannerImage: null,
  options: { titleLanguage: "ENGLISH", displayAdultContent: false },
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

describe("synthetic email", () => {
  it("round-trips the AniList id", () => {
    expect(anilistEmail(5121)).toBe("anilist-5121@users.anilist.invalid")
    expect(anilistIdFromEmail("ANILIST-5121@users.anilist.invalid")).toBe(5121)
  })

  it("honors a custom domain and rejects other addresses", () => {
    expect(anilistIdFromEmail(anilistEmail(7, "u.example.invalid"), "u.example.invalid")).toBe(7)
    expect(anilistIdFromEmail("anilist-7@u.example.invalid")).toBeNull()
    expect(anilistIdFromEmail("anilist-7@usersXanilist.invalid")).toBeNull()
    expect(anilistIdFromEmail("someone@gmail.com")).toBeNull()
    expect(anilistIdFromEmail(null)).toBeNull()
  })
})

describe("anilist()", () => {
  it("has AniList defaults", () => {
    const cfg = anilist({ clientId: "1", clientSecret: "s" })
    expect(cfg.providerId).toBe("anilist")
    expect(cfg.pkce).toBe(true)
    expect(cfg.scopes).toEqual([])
    expect(cfg.overrideUserInfo).toBe(true)
  })

  it("exchanges the code with a JSON body", async () => {
    const fetch = vi.fn(async () => json({ access_token: "tok", token_type: "Bearer", expires_in: 31536000 }))
    const cfg = anilist({ clientId: "1", clientSecret: "s", fetch })
    const tokens = await cfg.getToken!({ code: "abc", redirectURI: "https://app/api/auth/callback/anilist", codeVerifier: "v" })

    expect(tokens.accessToken).toBe("tok")
    expect(tokens.accessTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 364 * 86_400_000)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(ANILIST_TOKEN_URL)
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json")
    expect(JSON.parse(init.body as string)).toEqual({
      grant_type: "authorization_code",
      client_id: "1",
      client_secret: "s",
      redirect_uri: "https://app/api/auth/callback/anilist",
      code: "abc",
      code_verifier: "v",
    })
  })

  it("throws on a failed token exchange", async () => {
    const cfg = anilist({ clientId: "1", clientSecret: "s", fetch: async () => json({ error: "invalid_grant" }, 400) })
    await expect(cfg.getToken!({ code: "x", redirectURI: "r" })).rejects.toThrow("HTTP 400")
  })

  it("builds the user from the GraphQL Viewer", async () => {
    const onViewer = vi.fn()
    const fetch = vi.fn(async () => json({ data: { Viewer: viewer } }))
    const cfg = anilist({ clientId: "1", clientSecret: "s", fetch, onViewer, emailDomain: "users.koryaku.invalid" })
    const info = await cfg.getUserInfo!({ accessToken: "tok" } as never)

    expect(info).toMatchObject({
      id: "5121",
      name: "Kuro",
      email: "anilist-5121@users.koryaku.invalid",
      emailVerified: false,
      image: "https://img/large.png",
      anilist: viewer,
    })
    expect(onViewer).toHaveBeenCalledWith(viewer)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(ANILIST_GRAPHQL_URL)
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok")
  })

  it("surfaces GraphQL errors", async () => {
    const cfg = anilist({ clientId: "1", clientSecret: "s", fetch: async () => json({ errors: [{ message: "Invalid token" }] }, 400) })
    await expect(cfg.getUserInfo!({ accessToken: "bad" } as never)).rejects.toThrow("Invalid token")
  })
})
