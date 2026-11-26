# better-auth-plunk

Email one-time codes for [Better Auth](https://better-auth.com), sent through
[Plunk](https://www.useplunk.com).

`plunkEmailOTP()` is Better Auth's own `emailOTP` plugin with sending filled in,
so the client plugin, endpoints and options are the same. It also fixes one
thing: Better Auth catches errors from `sendVerificationOTP` and still answers
`{ success: true }`, so a user whose code never left waits for an email that is
not coming. Here a failed send answers **503** with code `EMAIL_SEND_FAILED`.

## Install

```sh
npm i better-auth-plunk
```

## Use

```ts
import { betterAuth } from "better-auth"
import { plunkEmailOTP } from "better-auth-plunk"

export const auth = betterAuth({
  // ...
  plugins: [
    plunkEmailOTP({
      appName: "Kanshelf",
      plunk: {
        apiKey: process.env.PLUNK_SECRET_KEY!,
        from: "hello@kanshelf.com", // domain verified in Plunk
        name: "Kanshelf",
      },
      // Any emailOTP option works here:
      otpLength: 6,
      expiresIn: 300,
      storeOTP: "hashed",
      allowedAttempts: 5,
    }),
  ],
})
```

The client stays Better Auth's:

```ts
import { emailOTPClient } from "better-auth/client/plugins"
const authClient = createAuthClient({ plugins: [emailOTPClient()] })

const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" })
if (error?.code === "EMAIL_SEND_FAILED") showToast(error.message)
```

## Your own email

The default email is a plain table layout that renders everywhere. Pass `render`
and `subject` to replace it, for example with React Email:

```tsx
import { render } from "@react-email/render"

plunkEmailOTP({
  plunk,
  subject: ({ otp, appName }) => `${otp} is your ${appName} code`,
  render: ({ otp }) => render(<SignInCodeEmail otp={otp} />),
})
```

`render` and `subject` get `{ otp, type, email, appName, expiresInMinutes }`.

## Options

All `emailOTP` options except `sendVerificationOTP`, plus:

| Option | Default | |
| --- | --- | --- |
| `plunk` | required | A `createPlunk()` client or its config (`apiKey`, `from`, `name`, `baseUrl` for self-hosted Plunk). |
| `appName` | `"your account"` | Used by the default subject and template. |
| `subject`, `render` | built in | Build the email. |
| `surfaceSendErrors` | `true` | Answer 503 on a failed send. |
| `onSendError` | | Called with the error, for logging or alerts. The stored code stays valid. |

With `advanced.backgroundTasks` set, sends finish after the response, so failures
can only reach `onSendError`.

## Just the client

```ts
import { createPlunk } from "better-auth-plunk"
await createPlunk({ apiKey, from }).send({ to, subject, html })
```

## License

MIT
