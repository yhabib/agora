# Agora — admin web UI

The back office for Agora: one inbox for feedback, bug reports and feature requests from all your apps.
Vite + React 19 + TypeScript + Tailwind CSS v4, served from a certified static-site canister.

## Commands

```bash
npm ci                 # install (lockfile is committed)

npm run dev:mock       # UI only, no backend, no Internet Identity — in-memory demo data
npm run dev            # against a local network (see below)
npm run build          # production build into dist/, server render, type-check, checks of dist/
npm run lint           # eslint
npm run typecheck      # tsc -b
```

### Mock mode

`VITE_MOCK=1` (what `dev:mock` sets) swaps the canister client for an in-memory backend
(`src/api/mock.ts`, seeded by `src/api/mockData.ts`) with ~40 realistic items across four projects
and a little artificial latency. It skips Internet Identity and signs you in as an admin.

- `/?mock=not-admin` shows the page for a person with no access.
- `/?mock=setup` shows a new install. The setup code is `0000-0000-0000-0000-0000-0000-0000-0000`.
- Signing out shows the first page; signing in again is instant.

### Settings of the build

| Environment variable | Value | What it does |
|---|---|---|
| `AGORA_SITE_URL` | `https://<address>`, with no slash at the end | `/` is the full landing page, `/about` exists, and the page has the canonical, `og:` and JSON-LD tags with this address. |
| `AGORA_ANALYTICS_SRC`, `AGORA_ANALYTICS_SITE`, `AGORA_ANALYTICS_CANISTER` | The address of the script, the name of the site, and the address of the canister for the events. Set the three, or none. | The page loads the script of Cloud Engine Analytics, and the policy in `dist/_headers` permits its origin. The dev server and mock mode never load it. |
| `VITE_II` | `local` | Signs in with the Internet Identity of the local network, for tests. Never set it for a deploy. |

A build with no settings is correct for each install, and a bundle must use it. Then `/` is a small sign-in page
(`src/signin/`), no file has an address, and the page loads no script of another origin. The app reads the id of the backend canister at run time, from the cookie
`ic_env` of the static-site canister. `scripts/check-dist.mjs` fails if a file has the id of another install.

### Landing page

`src/landing/` is the public page of Agora. Only a build with `AGORA_SITE_URL` has it. `docs/DESIGN.md` has its rules.

- `/` shows it to a device that did not sign in before. The flag `agora.session` in `localStorage` selects
  the view, and `public/theme-init.js` reads it before the first paint. `signOut()` removes the flag.
- `/about` always shows it.
- `src/landing/head.html` has its tags. The build puts them into `index.html`.
- `?step=0` to `?step=3` starts the demo at a step. `?theme=light` or `?theme=dark` sets the theme for one page load.
- `scripts/prerender.mjs` writes the first page into `dist/index.html`. The first render in the browser must be equal to
  the server render, so read `window`, `localStorage` and the time only after the first render.
- `scripts/check-dist.mjs` checks the chunk sizes, the modules in each chunk, the meta tags, the words of the page and
  the decisions of `theme-init.js`. The landing chunk must not contain the router, TanStack Query, Radix, Sonner,
  `@icp-sdk`, `src/api/` or `src/pages/`.
- `src/landing/Stage.tsx` and `src/landing/demo/` are a lazy chunk. `dist/index.html` holds the start state, so the
  first view is complete before the chunk arrives. The stage has the attribute `data-ready` when its controls work.
- The sign-in code (`src/lib/auth.ts`) is a separate chunk. It loads when the browser is idle.

#### The demo

- `demo/model.ts` holds one pure reducer, and `demo/state.ts` holds the state and the start state. The reducer never
  reads the clock, `navigator` or `window`: the event carries these values. The comment at the top of `model.ts` lists
  the known differences from the product.
- `demo/guide.ts` gives the text of the guide line. `demo/data.ts` holds the sample apps and the start texts.
- `scripts/check-demo.mjs` plays 32 scenarios on the reducer. `npm run build` runs it. If you change a rule of the demo,
  change its scenario.
- An animation class comes from `demo.motion`. The next event clears it, so no animation starts a second time. The
  return of a reply is the exception: `widget[app].fresh` stays true until the visitor can see the mark, and
  `EntryPoint.tsx` sends the event `arrived` when the motion ends.
- The assistant pane is scripted. It always shows "Scripted demo". It has no field for a request, no delay and no
  "thinking" state, it names no assistant product, and each call is a real method of `src/backend/backend.did`.
- `demo/EntryPoint.tsx` is the only file that draws the edge mark (`docs/DOT.md`) for the sample apps. Its sizes
  and its motion are the `lp-` classes in `src/index.css`. The page calls it "the dot".
- `demo/PointStep.tsx` is the step "Point at it". It puts one button over each element with the attribute `data-thing`.
  `thingsOf()` in `demo/data.ts` holds the same names. If you add a thing, add it in the two places.

### Against a local network

```bash
icp network start -d
icp deploy backend
cd src/frontend && npm run dev
```

`vite.config.ts` reads the root key and backend canister id via `icp network status` /
`icp canister status backend --id-only` and sets the same `ic_env` cookie the asset canister sets in
production, and proxies `/api` to the local replica. Use `ICP_ENVIRONMENT=<env>` to target another
environment. Sign-in uses mainnet Internet Identity (the local network trusts it). Your II principal
must be an admin. On a new network, read the setup code with `icp canister logs backend`, and enter it after the sign-in.

### Deploy

`icp deploy frontend` (or `-e ic`) runs `npm ci` (only if the lock file
changed) and `npm run build`, and uploads `dist/`. Set `AGORA_SITE_URL` only for an install that shows the landing page.
`public/_redirects` provides the SPA fallback and `public/_headers` the CSP / security / cache headers.

## Structure

```
src/
  api/          AgoraApi interface + friendly types (types.ts), canister client (canister.ts),
                mock backend (mock.ts, mockData.ts), TanStack Query hooks with optimistic updates (queries.ts)
  bindings/     generated by @icp-sdk/bindgen from ../backend/backend.did (git-ignored)
  lib/          session (II auth), theme, hotkeys, inbox URL state, time formatting, clipboard
  components/   UI primitives (ui.tsx), domain atoms (status/kind/priority/project), app shell,
                inbox list/filters/menus/tag picker/summary, thread view, integration snippets, project dialog
  landing/      the public landing page (its own chunk)
  signin/       the small first page of an install with no landing page (its own chunk)
  pages/        Gate (sign-in), NoAccess (setup code / your principal), Inbox + FeedbackDetail, Projects, ProjectDetail, Settings
```

Notes:

- The bindgen Candid parser rejects named method arguments (`(apiKey : text, …)`) and unquoted keyword
  field names, so `vite.config.ts` generates bindings from a sanitized copy of `backend.did` in
  `node_modules/.agora/`. The source `.did` is untouched.
- The generated wrapper can't send `opt opt` "clear" values, so `updateFeedback` uses the raw Candid actor.
- Inbox filters and the open item live in the URL (`/inbox/42?status=all&project=gym-tracker&q=timer`).

## Keyboard

`j`/`k` move · `Enter`/`o` open · `[`/`]` previous and next · `Esc` close · `x` select · `/` search ·
`f` filter · `e` handled · `u` needs you · `r` reply · `n` note · `1`–`5` status · `g i/p/s` go to ·
`?` all shortcuts · `⌘/Ctrl+Enter` send · `⌘/Ctrl+Shift+Enter` send and close.
