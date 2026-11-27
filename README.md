# better-auth-plugins

Small, tested plugins for [Better Auth](https://better-auth.com), pulled out of
apps running in production.

| Package | What it does |
| --- | --- |
| [`better-auth-anilist`](packages/anilist) | Sign in with AniList. Handles AniList's JSON token endpoint, its GraphQL-only profile, and its missing email. |
| [`better-auth-plunk`](packages/plunk) | Email OTP sent through [Plunk](https://www.useplunk.com), with failed sends reported to the client instead of answered with `success: true`. |

Both target Better Auth `^1.7` and are ESM only.

## Develop

```sh
pnpm install
pnpm test        # vitest, including a real Better Auth instance for the OTP plugin
pnpm typecheck
pnpm build       # tsdown → packages/*/dist
```

## Releasing

Bump `version` in `packages/<name>/package.json`, commit, then tag and push:
`git tag anilist-v0.1.1 && git push --tags` (or `plunk-v…`). The Release
workflow tests, builds and publishes that package through npm trusted
publishing.

## Upstream

The goal is to upstream what fits. See [UPSTREAM.md](UPSTREAM.md) for the
proposals drafted for the Better Auth repo.

## License

MIT
