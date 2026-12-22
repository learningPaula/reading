# Deploy

**Use GitHub Pages. You don't need Cloudflare.** The app is static files with no backend, and Pages
gives free HTTPS, which the PWA, offline mode and microphone need. The workflow
`.github/workflows/deploy.yml` already tests, builds and deploys every push to `main`.

Consider Cloudflare only if you want a **private repo for free**: on GitHub Free, Pages needs a
public one.

## 1. Pick the address first

Progress and recordings are stored on the tablet **per address**. Changing it later means
export, reinstall, import.

| Option                          | Address                        | Cost   | Use when                             |
| ------------------------------- | ------------------------------ | ------ | ------------------------------------ |
| Free GitHub org **(default)**   | `https://<org>.github.io`      | free   | you have no domain                   |
| Own subdomain                   | `https://czytanie.<domain>`    | domain | you have a domain                    |
| Project page on your account    | `https://<user>.github.io/...` | free   | only if the account has no other Pages |

For the default: create a free organization on GitHub. The repo must be named exactly
`<org>.github.io`.

## 2. Deploy

The repo is public: never commit the child's name, recordings or photos. Your commit author
name and email become public too.

Run from the main project folder (not a worktree):

```bash
gh repo create <org>/<org>.github.io --public --source=. --remote=origin
git push -u origin main
```

Then on GitHub:

1. **Settings → Pages → Source: GitHub Actions**.
2. **Actions → "CI & GitHub Pages"**: wait for green. If the deploy job failed because Pages was not
   enabled yet, click **Run workflow**.
3. Own subdomain only: set it in **Settings → Pages → Custom domain**, add a DNS `CNAME` record
   `czytanie` → `<account>.github.io`, turn on **Enforce HTTPS**, then **Run workflow** again.

## 3. Install on the tablet

- **iPad:** Safari → Share → Add to Home Screen, keep "Open as Web App" on.
- **Android:** Chrome → ⋮ → Install app.

Open it from the icon once online and wait until the parent panel shows "Działanie offline: gotowe"
(about a minute the first time). Then close it, turn on airplane mode and open it again. To get
there: hold the padlock for 3 s, tap the number it asks for and open the tab "O aplikacji".

## Updating

Push to `main`. The tablet downloads the new version in the background; apply it with
"Zainstaluj aktualizację" in the parent panel, tab "O aplikacji". It also installs itself at the next
start after the app has been closed completely.

The very first published version (Etap 1) is different: its panel asks for no number and has no tabs,
so the button is right there. It also has a bug: it can keep saying "brak nowej wersji" after
a download that broke off. If it does so several minutes after a deploy, close the app completely and
open it again.

More detail: [docs/HOSTING.md](docs/HOSTING.md).
