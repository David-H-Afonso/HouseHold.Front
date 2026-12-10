# Household

[English](README.md) · [Español](README.es.md) · [API](https://github.com/David-H-Afonso/HouseHold.Api) · [Actions](https://github.com/David-H-Afonso/HouseHold.Front/actions) · [Releases](https://github.com/David-H-Afonso/HouseHold.Front/releases)

Household is a self-hosted dashboard for what needs your attention today and how
your home services are doing. It brings connected apps into one place with a single
Household account.

![Household Home with sample tasks, tracking updates, and application health](docs/images/home-demo.webp)

*Home shown with demo data.*

- **Home and Agenda:** see saved daily readings, work through tasks and browse the calendar.
- **Library:** browse games, pick up a Jellyfin title, see Jellywatch releases and make Seerr requests.
- **Seguimiento:** track manga, versions and prices. Manual checks run in the background.
  Preview a Watchboard backup before importing it, or transfer widget preferences and sources as JSON.
- **Services:** check app health, see workflow status and manage account connections.
  Switch between light, dark and Games Database palettes on mobile or desktop.

## Install on mobile

Open Household over HTTPS and choose **Install app** in the browser, or use the install button under **Settings → Profile**. An installed app opens in standalone mode without the address bar.

Open `/noticias/` in the browser to add **Household Noticias** to the home screen. Android can also open the **Noticias** shortcut from the installed Household icon. If the browser does not offer a separate installation, use its add-to-home-screen menu to save the News page. Replace any older browser-only shortcut if it still opens with the address bar.

Android and the installing browser control how external links open. In the installed News reader you can copy the original address and open it in another browser.

## Run locally

Install **Node.js 22.13+**, **npm 10+**, and start the
[Household API](https://github.com/David-H-Afonso/HouseHold.Api).

```sh
git clone https://github.com/David-H-Afonso/HouseHold.Front.git Household.Front
cd Household.Front
npm ci --include=optional
npm run dev -- --host localhost
```

Open **http://localhost:5173** and sign in with the account created by the API.
The dev client uses `http://localhost:5019` by default. To use a different local API,
set `VITE_API_BASE_URL` in `.env.local` and allow the web origin in the API's
`CORS_ALLOWED_ORIGINS` setting. Keep browser configuration free of credentials.

## Build and test

```sh
npm run lint
npm run test -- --run
npm run build
node scripts/versioning/cli.mjs install
```

`npm run build` checks TypeScript and generates `dist/`. To test the compiled app
locally, set `VITE_API_BASE_URL` before building and run `npm run preview -- --host localhost`.
Allow `http://localhost:4173` in the API for Vite's default preview port.

The Docker image serves the SPA with nginx. At container startup, `API_BASE_URL`
(with `VITE_API_BASE_URL` as a fallback) becomes the browser's API URL. The default
`/api` keeps requests on the same origin and proxies them to `household-api:8080`.
The [Compose example](https://github.com/David-H-Afonso/HouseHold.Api/blob/main/docker-compose.example.yml)
defines the API service. For same-origin proxying, put the web container on the
same Docker network so it can resolve `household-api`.

## Versioning and support

Use Household API **2.2.0 or later** for persistent provider grants, background
tracking checks and saving the Komga address from the web. Open
**Settings → Integrations** to link a provider, check whether its grant has
time-based expiry, or configure Komga. Follow the
[provider rollout guide](https://github.com/David-H-Afonso/HouseHold.Api/blob/main/docs/provider-accounts.md)
for the matching versions. A previously expired connection needs new consent once.

The [commit and version rules](scripts/versioning/README.md) calculate a version
from every Conventional Commit and keep the npm manifest and lockfile synchronized.
Pushes to `ci/*` validate the range and build the amd64/arm64 image without publishing
it. On `master`, Actions publish the tested HEAD as
`ghcr.io/david-h-afonso/household-front:<version>` and a matching GitHub release.
The workflow does not deploy to a host.

If the frontend cannot connect, verify the API URL, allowed origin and `/health`.
An application that is reachable but still needs account access will appear in
Settings → Integrations. If `npm ci` reports missing native packages, use the
committed lockfile and `npm ci --include=optional`. Report bugs in
[GitHub Issues](https://github.com/David-H-Afonso/HouseHold.Front/issues).

## License

[MIT](LICENSE.md). Bundled fonts retain their licenses in [`public/type/`](public/type/).
