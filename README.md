# running-portfolio

A personal running site that updates itself from COROS. The design lives locally in `research/design/running-portfolio.md` (not committed).

## Status: M1 spike

`.github/workflows/spike.yml` (manual) shows that the official COROS MCP works unattended from GitHub Actions. It restores the COROS token from a secret, can force a token refresh, lists the last 14 days of runs, downloads one FIT file, and saves any rotated token back to the secret. It logs only counts, shapes and booleans: no token values, no FIT bytes, no coordinates.

```sh
npm ci --ignore-scripts
npm test            # unit tests (node:test)
npm run typecheck   # tsc --noEmit
```

## Repository settings

| Kind | Name | Value |
|---|---|---|
| Variable | `MCP_ISSUER_URL` | `https://mcpus.coros.com` (the COROS account's region) |
| Secret | `COROS_TOKEN_JSON` | The CLI's token file, set by the runbook below and rotated by CI |
| Secret | `SECRETS_PAT` | Fine-grained PAT: this repo only, **Secrets: read and write**, 1-year expiry (set a calendar reminder) |

## Re-login runbook

Use this the first time, or when a run fails with a token error (`invalid_grant`, "COROS_TOKEN_JSON is missing or invalid"):

```sh
T=$(mktemp); R=$(mktemp -d)
MCP_ISSUER_URL=https://mcpus.coros.com MCP_CACHE_ROOT=$R MCP_CACHE_PATH=$T npx -y coros-mcp@0.1.1 login \
  && test -s "$T" && gh secret set COROS_TOKEN_JSON < "$T"   # approve in the browser
rm -rf "$T" "$R"
```

The `&& test -s` makes sure a failed or cancelled login never overwrites the secret with an empty file.

This gives CI its own token family. Never use that token file on a laptop afterwards, because a local call could rotate it and leave CI's copy stale.

If a run fails because the access token was rejected before it expired, the CLI won't refresh by itself. Run the `spike` workflow with `force_refresh: true`.

Known limit (for M4): the CLI's refresh request has no timeout of its own. If the 90 s wrapper timeout kills it after COROS rotated the token but before the response was saved, the new refresh token is lost and a re-login is needed.
