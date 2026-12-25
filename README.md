# VI Apps

The catalogue of apps for **App Store VI**, a mod that adds apps to the phone in GTA VI.

**Made an app?** Read [the guide](https://vi-apps.vercel.app/guide), make an account and [upload it](https://vi-apps.vercel.app/dashboard/new). It is checked in your browser and again on the site; then a person looks at it.

## How it works

| Where | What |
|---|---|
| Releases | The zips, exactly as they were approved. The store in the game downloads them from here |
| `lib/`, `api/site.mjs` | The site: accounts, apps, ratings, comments, reviews, `catalog.json`. Postgres (Neon) on Vercel |
| `site/`, `tools/build.mjs` | Scripts, styles, the guide and the forms |
| `front/` | What the store in the game puts forward: `front.json` and its pictures |
| `template/my_app` | The template to start from |
| `tools/check.mjs` | The check, the same in the browser and on the site. It never runs anything from a zip |
| `tools/publish.mjs` | Every 15 minutes GitHub Actions puts approved zips into releases, and every hour it counts downloads |
| `apps/`, `tools/seed.mjs` | The first apps, to start a new database with |

Node 22 or newer: `npm ci`, `node tools/build.mjs`, `node tools/dev.mjs` (a database in memory, nothing to set up), `node --test`.
Check a zip: `node tools/check-cli.mjs my_app.zip`

Fan-made. It has nothing to do with Rockstar Games, Take-Two or Apple. Every app belongs to its maker; to have something taken off, open an issue or tell us on Discord.
