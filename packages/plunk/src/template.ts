export type OTPType = "sign-in" | "email-verification" | "forget-password" | "change-email"

export interface OTPEmailInput {
  otp: string
  type: OTPType
  email: string
  appName: string
  /** Minutes the code stays valid. */
  expiresInMinutes: number
}

const PURPOSE: Record<OTPType, string> = {
  "sign-in": "sign in",
  "email-verification": "verify your email",
  "forget-password": "reset your password",
  "change-email": "confirm your new email",
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

export function defaultSubject({ otp, appName }: OTPEmailInput): string {
  return `${otp} is your ${appName} code`
}

/** A plain, table-based email that renders in every client. Replace it with `render`. */
export function defaultTemplate({ otp, type, appName, expiresInMinutes }: OTPEmailInput): string {
  const app = escapeHtml(appName)
  const code = escapeHtml(otp)
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#18181b">
    <span style="display:none;max-height:0;overflow:hidden">${code} is your ${app} code</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:12px;padding:32px">
          <tr><td style="font-size:16px;font-weight:600;padding-bottom:16px">${app}</td></tr>
          <tr><td style="font-size:15px;line-height:22px;padding-bottom:20px">Use this code to ${PURPOSE[type]}:</td></tr>
          <tr><td style="font-size:32px;font-weight:700;letter-spacing:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding-bottom:20px">${code}</td></tr>
          <tr><td style="font-size:13px;line-height:20px;color:#71717a">It expires in ${expiresInMinutes} minutes. If you didn't ask for it, you can ignore this email.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}
