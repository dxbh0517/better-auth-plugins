# better-auth-anilist

Sign in with [AniList](https://anilist.co) in [Better Auth](https://better-auth.com).

AniList is OAuth2, but not quite standard. This provider handles the differences:

- **JSON token exchange.** AniList's token endpoint (Laravel Passport) wants a JSON body.
- **No userinfo endpoint.** The profile comes from the GraphQL `Viewer` query.
- **No email.** Better Auth keys users by email, so each user gets a synthetic,
  non-deliverable address: `anilist-<id>@users.anilist.invalid` (`.invalid` is
  reserved by RFC 2606). Ask users for a real address separately if you need one.
- **Long-lived tokens.** Access tokens last a year and there are no refresh tokens.

## Install

```sh
npm i better-auth-anilist
```

## Use

1. Create an API client at <https://anilist.co/settings/developer>. Set its
   redirect URL to `https://your.app/api/auth/callback/anilist`
   (`{baseURL}{basePath}/callback/anilist`).
2. Add the provider:

```ts
import { betterAuth } from "better-auth"
import { genericOAuth } from "better-auth/plugins/generic-oauth"
import { anilist } from "better-auth-anilist"

export const auth = betterAuth({
  // ...
  plugins: [
    genericOAuth({
      config: [
        anilist({
          clientId: process.env.ANILIST_CLIENT_ID!,
          clientSecret: process.env.ANILIST_CLIENT_SECRET!,
        }),
      ],
    }),
  ],
})
```

3. Sign in from the client:

```ts
await authClient.signIn.social({ provider: "anilist", callbackURL: "/" })
```

## Options

Everything from Better Auth's `BaseOAuthProviderOptions` except `scopes` (AniList
has none), plus:

| Option | Default | |
| --- | --- | --- |
| `emailDomain` | `users.anilist.invalid` | Domain of the synthetic email. |
| `mapProfileToUser` | | Map the profile to your user fields. The raw viewer is on `profile.anilist`. |
| `onViewer` | | Called with the full `Viewer` after each sign-in. |
| `pkce` | `true` | |
| `overrideUserInfo` | `true` | Keep name and avatar in sync with AniList. |
| `fetch` | global `fetch` | For tests and proxies. |

Store AniList preferences with `additionalFields` and `mapProfileToUser`:

```ts
anilist({
  clientId, clientSecret,
  mapProfileToUser: (p) => ({
    anilistId: Number(p.id),
    titleLanguage: (p.anilist as AniListViewer).options?.titleLanguage ?? "ROMAJI",
  }),
})
```

## Calling AniList for the user

Turn on `account.encryptOAuthTokens`. Find the user's account row with
`providerId = "anilist"`, then read the decrypted token with
`auth.api.getAccessToken({ body: { accountId: account.id, userId } })`.

## Helpers

- `anilistEmail(id, domain?)` and `anilistIdFromEmail(email, domain?)` map between
  AniList ids and synthetic emails, for example to reject non-AniList users in a
  `databaseHooks.user.create.before` hook.
- `fetchAniListViewer(token)` runs the `Viewer` query.

## License

MIT
