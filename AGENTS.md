# Agora: notes for coding agents

Agora is a feedback inbox that a person installs on their own cloud engine (Internet Computer).
Client apps submit feedback over HTTP. An admin triages and replies in the web UI. The apps show
the replies to their users, through a secret token for each thread.

Read `CONTRIBUTING.md` for the setup, the layout and the rules of a change.

## Map

- `src/backend/`: the Motoko canister. `main.mo` holds the state only. The logic is in `lib/`, the
  public methods are in `mixins/`, and the types are in `types.mo`. Migrations are in `migrations/`
  (a chain that mops manages). The interface is `backend.did`: write it with
  `mops generate candid backend`.
- `src/frontend/`: the admin UI and the sign-in page, a static-site canister. See its `README.md`.
- `sdk/js`, `sdk/swift`: the client SDKs. `docs/INTEGRATION.md` is the guide for app developers.
- `docs/DESIGN.md` and `docs/DOT.md`: the design rules. Read them before a visual change.
- `icp.yaml`: the two canisters. `icp_appmanifest.yaml`: what the engine console shows for a bundle.
- `scripts/release.sh`: builds the release files. `scripts/bundle-test.sh`: installs a bundle and uses it.

## Commands

- All checks: `bash scripts/validate.sh`. Run it before each push.
- Backend, fast: `mops check --fix`. Tests: `mops test`.
- Admin UI with sample data: `cd src/frontend && npm run dev:mock`.
- Local network: `icp network start -d && icp deploy`. Use `icp`, not `dfx`.

## Rules

- An install must keep its data in each upgrade. A new shape of the stored data needs a new
  migration. `mops check` compares with `deployed/backend.most`. Do not edit that file by hand.
- Never use `--mode reinstall` on an install: it deletes all data.
- No file may name one install: no canister id, no engine, no principal. `scripts/release.sh` fails
  if a bundle has a canister id. The values of one install go in `deploy/owner.sh`, which git ignores.
- Do not create `/.well-known/ii-derivation-origin`. It changes the principal of each admin, so they
  lose their access.
- Canisters on an engine hold 0 cycles. Do not attach cycles to a call.
- Do not add a dependency, raise a size budget or delete a file without a yes from the maintainer.
- Do not deploy to an engine, push a tag or publish a package. The maintainer does this.
- Write comments and documents in simple English: short sentences, active voice, no em-dash.

## ICP skills

Before you write ICP code, read the index of the skills one time in a session:
https://skills.internetcomputer.org/.well-known/skills/index.json
Then fetch the skill that fits the task
(https://skills.internetcomputer.org/.well-known/skills/{name}/SKILL.md) and follow it. A skill wins
over general knowledge.
