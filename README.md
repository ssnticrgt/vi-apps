# VI Apps

The catalogue of apps for **App Store VI**, a mod that adds apps to the phone in GTA VI.

**Made an app?** Read the guide on the site, then [send it](../../issues/new?template=submit.yml). A robot checks the zip and answers in a minute or two; then a person looks at it.

## How it works

| Where | What |
|---|---|
| `apps/` | One folder for each app in the catalogue: its card, icon and screenshots |
| Releases | The zips, exactly as they were checked |
| `front/` | What the store in the game puts forward: `front.json` and its pictures |
| `template/lucky_dice` | The example to start from |
| `tools/check.mjs` | The check, the same on the site and in the robot. It never runs anything from a zip |
| `tools/robot.mjs` | Answers submissions, and publishes one when a maintainer adds the label `approved` |
| `tools/build.mjs` | Makes the site and `catalog.json` in `dist/` |
| `trusted.json` | Makers who may send `.dll`, `.asi` and programs |

Needs Node 22 or newer and no packages: `node --test`, `node tools/build.mjs`, `node tools/dev.mjs`.
Check a zip: `node tools/check-cli.mjs my_app.zip`

Fan-made. It has nothing to do with Rockstar Games, Take-Two or Apple. Every app belongs to its maker; to have something taken off, open an issue or tell us on Discord.
