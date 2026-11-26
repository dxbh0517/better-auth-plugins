# Upstream proposals for better-auth/better-auth

Drafts only. Nothing here has been filed yet.

## 1. PR: add an `anilist` provider helper to `generic-oauth`

Better Auth ships provider helpers in `src/plugins/generic-oauth/providers/`
(`patreon`, `gumroad`, `slack`, ...). `packages/anilist/src/index.ts` follows the same
shape (`BaseOAuthProviderOptions` in, `GenericOAuthConfig<"anilist">` out), so the
PR is mostly a move:

- `src/plugins/generic-oauth/providers/anilist.ts`: the helper, switched to
  `betterFetch` like the other providers, without the `fetch` option.
- Export it from `providers/index.ts` and `generic-oauth/index.ts`.
- Tests next to the existing provider tests, ported from `packages/anilist/src/index.test.ts`.
- Docs: a section on the generic OAuth page, noting that AniList shares no email
  and the helper builds a synthetic `.invalid` address.

Open question for maintainers: whether the synthetic email belongs in core or
should be left to `mapProfileToUser`.

## 2. Issue: errors from `sendVerificationOTP` are swallowed

**Title:** emailOTP: a failed `sendVerificationOTP` still returns `{ success: true }`

`/email-otp/send-verification-otp` wraps the callback in
`ctx.context.runInBackgroundOrAwait`, which catches and logs every error. With no
`backgroundTasks` handler the send is awaited, so the failure is known before the
response, but the client still gets `{ success: true }` and waits for an email
that never comes.

Repro: `emailOTP({ sendVerificationOTP: async () => { throw new Error("down") } })`,
then `auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } })` resolves.

Proposal: an option such as `throwOnSendError` (or the default, when no background
handler is set) that rethrows as a 503 with a stable error code. `better-auth-plunk`
does this today with an after-hook; see `packages/plunk/src/index.ts`.

The same `runInBackgroundOrAwait` pattern is used for verification and
password-reset emails, so the fix could be general.
