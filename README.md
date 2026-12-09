# running-portfolio

A personal running site that updates itself from COROS. The design lives locally in `research/design/running-portfolio.md` (not committed).

## Screenshots

**Home:** distance this year against last year, personal bests, the latest run, and how my running time splits between easy, threshold and interval. Each run is labelled by a classifier trained on 703 runs labelled from my own training notes (88 % cross-validated accuracy; `lib/workouts.ts`, `scripts/label-workouts.ts`).

![Home](docs/screenshots/home.png)

**Records:** the progression of each record, and predicted times from a curve fitted to my own records and GPS best efforts, shifted so that no prediction is slower than its record (`predictedTimes` in `lib/derive.ts`).

![Records](docs/screenshots/records.png)

**Training:** my coach's plan as a month calendar, each day labelled and matched to the run I did. Hovering shows the session. Plans are pasted into `/plan/`, and Claude reads them into sessions (`scripts/plan.ts`, `.github/workflows/plan.yml`).

![Training](docs/screenshots/training.png)

## Site

https://rampex1.github.io/running-portfolio/ — built by Astro from `data/` (GitHub Pages). It is deployed:
- after every sync run that commits a new run (`sync.yml`);
- every day at 06:17 UTC, so "today", YTD and the streak stay current;
- on every push to `main` by you (`deploy.yml`), e.g. an `overrides.json` edit. It is live within minutes.

Every deploy builds `main`'s head; the footer shows the commit it was built from. Pull requests run tests and a build (`ci.yml`).

Local preview: `nvm use && npm ci --ignore-scripts && npm run dev` (Node 24, see `.nvmrc`).

## Hourly sync

`.github/workflows/sync.yml` runs at minute 17 of every hour on the default branch:
- restores the COROS token;
- lists the last 7 days of runs;
- downloads each new run's FIT and writes `data/runs/<YYYY>/coros-<id>.json`;
- commits, rebasing over any concurrent push;
- saves a rotated token back to the secret.

Each run in the list is handled one way:
- **Already written:** only its name is updated, with no download.
- **Same run already imported** (start within 60 s, distance within 1 %): skipped.
- **Listed in `data/overrides.json` `hidden`:** never written.
- **Failed to download or parse:** recorded in `data/sync-failures.json` and retried after 24 h. The job turns red only after the good runs are committed.

The logs show counts only: no names, ids, coordinates or token values.

- **Dry run:** start the workflow by hand with `dry_run: true`. It lists and plans without downloading, writing or committing anything.
- **Hiding a run:** add its id to `hidden` in `data/overrides.json`, e.g. `{"hidden": ["coros-123"]}`, and delete its file. Exception: for an *imported* run less than 7 days old, wait to delete its file until the run is more than 7 days old. Sync matches the COROS copy against that file; without it, the COROS copy would be published as a new run. (This only matters until 2026-12-14, the last import date plus 7 days.)
- **Ignoring a glitchy GPS effort:** add `{"run": "<run id>", "distance": "1k"}` to `ignore_efforts` in `data/overrides.json` (distance is one of `1k`, `1mi`, `5k`, `10k`, `HM`, `M`). That effort no longer counts as a PR anywhere; the run itself and its other distances still count.
- **Local commands:** `npm run sync -- <restore|list|save-token|process|heartbeat|commit|report>`. They need `RUNNER_TEMP`, and are normally run only by the workflow.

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
| Secret | `SECRETS_PAT` | Fine-grained PAT: this repo only, **Secrets: read and write**, 1-year expiry (set a calendar reminder). Set with `gh secret set SECRETS_PAT --repo Rampex1/running-portfolio` |
| Variable | `TZ_HOME` | Optional; default `America/Toronto` |
| Secret | `ANTHROPIC_API_KEY` | Claude API key for the `plan` workflow (reading a pasted training plan). Set with `gh secret set ANTHROPIC_API_KEY -R Rampex1/running-portfolio` |
| Secret | `PRIVATE_ZONES` | Only if `privacy.json` is `{"routes":"hidden"}`: the contents of `.private/zones.json` |

## Re-login runbook

Use this the first time, or when a run fails with a token error (`invalid_grant`, "COROS_TOKEN_JSON is missing or invalid"):

```sh
T=$(mktemp); R=$(mktemp -d)
MCP_ISSUER_URL=https://mcpus.coros.com MCP_CACHE_ROOT=$R MCP_CACHE_PATH=$T npx -y coros-mcp@0.1.1 login \
  && test -s "$T" && gh secret set COROS_TOKEN_JSON --repo Rampex1/running-portfolio < "$T"   # approve in the browser
rm -rf "$T" "$R"
```

The `&& test -s` makes sure a failed or cancelled login never overwrites the secret with an empty file.

This gives CI its own token family. Never use that token file on a laptop afterwards, because a local call could rotate it and leave CI's copy stale.

If a run fails because the access token was rejected before it expired, the CLI won't refresh by itself. Run the `sync` workflow by hand with `force_refresh: true`.

Known limit: the CLI's refresh request has no timeout of its own. If the 90 s wrapper timeout kills it after COROS rotated the token but before the response was saved, the new refresh token is lost and a re-login is needed.

## History import (one-time, local)

Route privacy is set in `privacy.json`: `{"routes":"full"}` publishes whole routes, including where runs start and end (the current choice, D15), and `{"routes":"hidden"}` trims 200 m from every start and end and removes the private zones. A missing file means hidden.

1. (Only for `hidden` routes.) Create the home zone **in your own terminal** (not through a chat or logged shell). It asks for `lat lon` on stdin, so the coordinates never reach shell history, and writes only to the git-ignored `.private/` folder:
   `node --experimental-strip-types scripts/zone.ts [radius_m=600]`
2. Unzip the Strava account archive into `export/` (git-ignored).
3. Dry run, then import:
   `node --experimental-strip-types scripts/import.ts export --dry-run`, then run the same command without `--dry-run`.
4. Check that home is at least 200 m inside a zone: `npm test` (`tests/private-zones.test.ts` runs only when `.private/` exists).
5. Review `.private/endpoints.html` (created by `node --experimental-strip-types scripts/endpoints-plot.ts`) before committing `data/runs/`.
