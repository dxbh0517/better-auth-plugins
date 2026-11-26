import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { describe, expect, it, vi } from "vitest"
import { createPlunk, EMAIL_SEND_FAILED, plunkEmailOTP, type PlunkClient, type PlunkMessage } from "./index"

function makeAuth(client: PlunkClient, extra: Partial<Parameters<typeof plunkEmailOTP>[0]> = {}) {
  const db = { user: [], session: [], account: [], verification: [] }
  return betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-123",
    database: memoryAdapter(db),
    rateLimit: { enabled: false },
    logger: { disabled: true },
    plugins: [plunkEmailOTP({ plunk: client, appName: "Shelf", ...extra })],
  })
}

describe("plunkEmailOTP", () => {
  it("sends the code through Plunk", async () => {
    const sent: PlunkMessage[] = []
    const auth = makeAuth({ send: async (m) => void sent.push(m) })
    const res = await auth.api.sendVerificationOTP({ body: { email: "Reader@Example.com", type: "sign-in" } })

    expect(res).toEqual({ success: true })
    expect(sent).toHaveLength(1)
    const otp = sent[0]!.subject.match(/^(\d{6}) is your Shelf code$/)?.[1]
    expect(otp).toBeDefined()
    expect(sent[0]!.html).toContain(otp)
    expect(sent[0]!.to.toLowerCase()).toBe("reader@example.com")
  })

  it("answers 503 EMAIL_SEND_FAILED when the send fails, instead of success", async () => {
    const onSendError = vi.fn()
    const auth = makeAuth({ send: async () => Promise.reject(new Error("domain not verified")) }, { onSendError })

    await expect(auth.api.sendVerificationOTP({ body: { email: "a@example.com", type: "sign-in" } })).rejects.toMatchObject({
      statusCode: 503,
      body: { code: EMAIL_SEND_FAILED },
    })
    expect(onSendError).toHaveBeenCalledOnce()
  })

  it("does not leak a failure into the next request", async () => {
    let fail = true
    const auth = makeAuth({ send: async () => (fail ? Promise.reject(new Error("down")) : undefined) })
    await expect(auth.api.sendVerificationOTP({ body: { email: "b@example.com", type: "sign-in" } })).rejects.toBeDefined()
    fail = false
    await expect(auth.api.sendVerificationOTP({ body: { email: "b@example.com", type: "sign-in" } })).resolves.toEqual({ success: true })
  })

  it("keeps Better Auth's behavior when surfaceSendErrors is false", async () => {
    const auth = makeAuth({ send: async () => Promise.reject(new Error("down")) }, { surfaceSendErrors: false })
    await expect(auth.api.sendVerificationOTP({ body: { email: "c@example.com", type: "sign-in" } })).resolves.toEqual({ success: true })
  })

  it("uses a custom renderer and subject", async () => {
    const sent: PlunkMessage[] = []
    const auth = makeAuth(
      { send: async (m) => void sent.push(m) },
      { render: ({ otp, type }) => `<p>${type}:${otp}</p>`, subject: ({ appName }) => `Your ${appName} login` },
    )
    await auth.api.sendVerificationOTP({ body: { email: "d@example.com", type: "sign-in" } })
    expect(sent[0]!.subject).toBe("Your Shelf login")
    expect(sent[0]!.html).toMatch(/^<p>sign-in:\d{6}<\/p>$/)
  })
})

describe("createPlunk", () => {
  it("posts to /v1/send with the sender", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }))
    await createPlunk({ apiKey: "sk_1", from: "hi@shelf.app", name: "Shelf", baseUrl: "https://plunk.self/", fetch }).send({
      to: "x@example.com",
      subject: "s",
      html: "<p>h</p>",
    })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("https://plunk.self/v1/send")
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_1")
    expect(JSON.parse(init.body as string)).toEqual({ to: "x@example.com", subject: "s", body: "<p>h</p>", from: "hi@shelf.app", name: "Shelf" })
  })

  it("throws PlunkError with the status on failure", async () => {
    const plunk = createPlunk({ apiKey: "sk_1", from: "hi@shelf.app", fetch: async () => new Response("bad sender", { status: 422 }) })
    await expect(plunk.send({ to: "x@example.com", subject: "s", html: "h" })).rejects.toMatchObject({ name: "PlunkError", status: 422 })
  })
})
