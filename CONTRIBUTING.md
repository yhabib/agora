# Contributing

Thank you for your help. This guide shows how to set up, check and propose a change. A coding agent reads [AGENTS.md](AGENTS.md) too.

For a large change, open an issue first. Then nobody does work that does not fit.

## Setup

You need git, Node.js 24 or later, and three tools:

```sh
npm install --global @icp-sdk/icp-cli@1.8.0 @icp-sdk/ic-wasm@0.11.1 ic-mops@3.5.1
```

Then clone the repository and install the packages:

```sh
git clone https://github.com/yhabib/agora
cd agora
mops install
(cd src/frontend && npm ci)
(cd sdk/js && npm ci)
```

## Run it

The admin UI with sample data, and with no backend:

```sh
cd src/frontend && npm run dev:mock
```

All of it on a local network. The CLI needs an identity that is not anonymous, so make one if you have none (`icp identity new dev --storage plaintext`, then `icp identity default dev`):

```sh
icp network start -d
icp deploy
icp canister logs backend
```

`icp deploy` prints two addresses. The admin UI is the one after `frontend:`. Open it, sign in with Internet Identity, and enter the setup code from the log. `icp network stop` stops the network.

To test the HTTP API, run `bash scripts/smoke.sh`. It makes a project, so the identity of your `icp` CLI must be an admin first:

```sh
icp canister call backend addAdmin "(principal \"$(icp identity principal)\")"
```

## Layout

| Path | What |
|---|---|
| `src/backend/` | The backend canister, in Motoko. `backend.did` is its interface. |
| `src/frontend/` | The admin UI: React, Vite and Tailwind CSS. It has its own [README](src/frontend/README.md). |
| `sdk/js/` | The web SDK: a client, and the dot |
| `sdk/swift/`, `Package.swift` | The Swift package. Swift reads only the `Package.swift` in the root. |
| `test/` | The tests of the backend |
| `docs/` | The [API](docs/API.md), the [integration guide](docs/INTEGRATION.md), and the design rules of the [dot](docs/DOT.md) and of the [admin UI](docs/DESIGN.md) |
| `scripts/` | The checks and the release |
| `deploy/` | The deploy of an install from the source. You do not need it for a contribution. |
| `deployed/backend.most` | The types of the stored data of the last deploy. `mops check` compares your change with it. |

## Validate

One command runs all the checks, in parallel:

```sh
bash scripts/validate.sh
```

The Swift tests run only on macOS. CI runs them for you.

CI also builds the bundle and installs it on a local network. To do the same:

```sh
RELEASE_ALLOW_UNRELEASED=1 bash scripts/release.sh v0.1.1 release
bash scripts/bundle-test.sh release/agora.icp
```

Use the version that is in `src/frontend/package.json`. The folder `release` must be empty, and your changes must be in a commit.

## Rules

- **Stored data.** An upgrade must keep all data. If you change the shape of the stored data, add a migration in `src/backend/migrations/`. Never edit a migration that is in a release.
- **Interface.** If you change a public method, run `mops generate candid backend`, and update `docs/API.md` and the text of `getApiDoc()`.
- **Size.** The builds check the size of each part. Do not raise a budget: make room.
- **Dependencies.** Ask in an issue before you add one. After a change of a lock file, run `node scripts/notices.mjs`.
- **Design.** Read [docs/DESIGN.md](docs/DESIGN.md) or [docs/DOT.md](docs/DOT.md) before a visual change.
- **Text.** Use simple, short sentences. No em-dash.

## Pull requests

- Make one change in each pull request.
- Say what you checked. For a visual change, add screenshots.
- If users see the change, add a line below "Unreleased" in `CHANGELOG.md`.

Your contribution gets the license of the project, [Apache-2.0](LICENSE).

## Release

The maintainer does this:

1. Set the version in `src/frontend/package.json` and `sdk/js/package.json`, and in the two lock files (`npm version <version> --no-git-tag-version` does it).
2. Set the same version in `Package.swift`, `docs/INTEGRATION.md`, `sdk/js/README.md` and `sdk/swift/README.md`, where they name one.
3. In `CHANGELOG.md`, move the lines of "Unreleased" to a new section with the version.
4. Run `bash scripts/release.sh --check v<version>`, and merge to `main`.
5. Push the tag `v<version>`. The workflow `release` builds the files, tests the bundle, and makes the GitHub release.
