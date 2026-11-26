/**
 * Email OTP for Better Auth, sent through Plunk.
 *
 * `plunkEmailOTP()` is Better Auth's own `emailOTP` plugin with the email sending
 * filled in, plus one fix: Better Auth catches errors thrown by
 * `sendVerificationOTP` and still answers `{ success: true }`, so a user whose
 * code never left waits for an email that is not coming. This plugin turns a
 * failed send into a 503 `EMAIL_SEND_FAILED` response the client can show.
 */
import { APIError, createAuthMiddleware } from "better-auth/api"
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins/email-otp"
import { createPlunk, type PlunkClient, type PlunkConfig } from "./plunk"
import { defaultSubject, defaultTemplate, type OTPEmailInput, type OTPType } from "./template"

export { createPlunk, DEFAULT_PLUNK_API_URL, PlunkError } from "./plunk"
export type { PlunkClient, PlunkConfig, PlunkMessage } from "./plunk"
export { defaultSubject, defaultTemplate } from "./template"
export type { OTPEmailInput, OTPType } from "./template"

export const EMAIL_SEND_FAILED = "EMAIL_SEND_FAILED"

export interface PlunkEmailOTPOptions extends Omit<EmailOTPOptions, "sendVerificationOTP"> {
  /** A Plunk client from `createPlunk()`, or the config to create one. */
  plunk: PlunkClient | PlunkConfig
  /** Name used in the default subject and template. @default "your account" */
  appName?: string
  /** Email subject. */
  subject?: (input: OTPEmailInput) => string
  /** Email HTML, for example `(i) => render(<MyEmail otp={i.otp} />)` with React Email. */
  render?: (input: OTPEmailInput) => string | Promise<string>
  /**
   * Answer with a 503 `EMAIL_SEND_FAILED` error when the email could not be sent.
   * Has no effect when `advanced.backgroundTasks` is set: the send then finishes
   * after the response. @default true
   */
  surfaceSendErrors?: boolean
  /** Called when a send fails, for logging or alerting. The code is still stored and valid. */
  onSendError?: (error: unknown, input: OTPEmailInput) => void | Promise<void>
}

/** Endpoints that send a code, and the body field holding the recipient. */
const SEND_PATHS: Record<string, "email" | "newEmail"> = {
  "/email-otp/send-verification-otp": "email",
  "/email-otp/request-password-reset": "email",
  "/forget-password/email-otp": "email",
  "/email-otp/request-email-change": "newEmail",
}

function isPlunkClient(p: PlunkClient | PlunkConfig): p is PlunkClient {
  return typeof (p as PlunkClient).send === "function"
}

export function plunkEmailOTP(options: PlunkEmailOTPOptions): ReturnType<typeof emailOTP> {
  const { plunk, appName = "your account", subject = defaultSubject, render = defaultTemplate, surfaceSendErrors = true, onSendError, ...otpOptions } = options
  const client = isPlunkClient(plunk) ? plunk : createPlunk(plunk)
  const expiresInMinutes = Math.max(1, Math.round((otpOptions.expiresIn ?? 300) / 60))

  // Sends in flight for the current request, by recipient. The after-hook reads and
  // clears the entry, so a send that fails after the response (background tasks)
  // finds no entry and cannot poison a later request.
  const inflight = new Map<string, "pending" | "failed">()

  const base = emailOTP({
    ...otpOptions,
    async sendVerificationOTP({ email, otp, type }) {
      const key = email.toLowerCase()
      const input: OTPEmailInput = { otp, type, email, appName, expiresInMinutes }
      inflight.set(key, "pending")
      try {
        await client.send({ to: email, subject: subject(input), html: await render(input) })
        if (inflight.get(key) === "pending") inflight.delete(key)
      } catch (err) {
        if (inflight.has(key)) inflight.set(key, "failed")
        await onSendError?.(err, input)
        throw err
      }
    },
  })

  const surfaceHook = {
    matcher: (ctx: { path?: string }) => surfaceSendErrors && !!ctx.path && ctx.path in SEND_PATHS,
    handler: createAuthMiddleware(async (ctx) => {
      const field = SEND_PATHS[ctx.path ?? ""]
      const recipient = field ? String((ctx.body as Record<string, unknown> | undefined)?.[field] ?? "").toLowerCase() : ""
      if (!recipient) return
      const state = inflight.get(recipient)
      inflight.delete(recipient)
      if (state === "failed") {
        throw new APIError("SERVICE_UNAVAILABLE", {
          code: EMAIL_SEND_FAILED,
          message: "We couldn't email your code. Try again in a minute.",
        })
      }
    }),
  }

  return {
    ...base,
    hooks: { ...base.hooks, after: [...(base.hooks?.after ?? []), surfaceHook] },
  }
}
