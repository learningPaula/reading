# Deploy

**Use GitHub Pages. You don't need Cloudflare.** The app is static files with no backend, and Pages
gives free HTTPS, which the PWA, offline mode and microphone need. The workflow
`.github/workflows/deploy.yml` already tests, builds and deploys every push to `main`.

On GitHub Free, Pages needs a public repo. To hide the code, buy GitHub Pro first: it keeps this
address. Cloudflare does it for free, but at a new address, where the app starts empty (section 1).

## 1. The address stays

Decided on 2026-12-22: the app stays at the project page of this account,
`https://<user>.github.io/<repo>/`. Progress and recordings are stored on the tablet **per address**,
and at a new one the app would start empty. So:

- Never rename the account or the repo, never delete the repo or transfer it to another account or
  organization, never make it private on GitHub Free, and never set a custom domain, here or on the
  account's own site (`<user>.github.io`). The installed app would stop getting updates.
- All Pages sites of the account share one storage on the tablet. Another page may delete only its
  own caches, databases and service workers. A rule to paste when you make a new page:
  [docs/HOSTING.md](docs/HOSTING.md#zasady-dla-wspólnego-adresu).

## 2. Deploy

Done. Every push to `main` tests, builds and publishes the app (about 10 minutes; watch **Actions →
"CI & GitHub Pages"**).

The repo is public: never commit the child's name, recordings or photos. Your commit author
name and email are public too.

To set it up from scratch: create a public repo with the same name on the same account (another
name is another address), push `main`, then choose **Settings → Pages → Source: GitHub Actions**.
If the deploy job failed because Pages was not enabled yet, click **Run workflow**.

## 3. Install on the tablet

- **iPad:** Safari → Share → Add to Home Screen, keep "Open as Web App" on.
- **Android:** Chrome → ⋮ → Install app.

Open it from the icon once online and wait until the parent panel shows "Działanie offline: gotowe"
(about a minute the first time). Then close it, turn on airplane mode and open it again. To get
there: hold the padlock for 3 s, tap the number it asks for and open the tab "O aplikacji".

## Updating

Push to `main`. The tablet downloads the new version in the background; apply it with
"Zainstaluj aktualizację" in the parent panel, tab "O aplikacji". It also installs itself at the next
start after the app has been closed completely. Two releases in a row are installed one after the
other: the panel offers the second one when the first one runs.

The very first published version (Etap 1) is different: its panel asks for no number and has no tabs,
so the button is right there. It also has a bug: it can keep saying "brak nowej wersji" after
a download that broke off. If it does so several minutes after a deploy, close the app completely and
open it again.

If you ever take a release back (push the older code), the panel can keep saying "brak nowej wersji"
although the older version is already downloaded. Open the app online for a minute, close it completely
and open it again. Never delete the app or its data for that.

Never take back a release that added a step to `src/storage/migrations.ts`: once the tablet has run
it, older code cannot open the database and the child cannot play. Keep the step and publish the
correction as a newer version.

More detail: [docs/HOSTING.md](docs/HOSTING.md).
