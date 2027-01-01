# Agora

**All your users, one inbox.** Agora collects the feedback from all your apps, and your reply shows up inside the app. No email, no ticket system, and no account for your users. It runs on your own cloud engine, so the data stays with you.

![The inbox of Agora with sample data: the threads that need an answer at the left, and one open thread with a reply field at the right.](docs/images/inbox.png)

1. **A user presses the dot** at the edge of your app, writes a message, and can point at the thing that is wrong.
2. **You answer** from one inbox for all your apps.
3. **The dot turns orange.** The user reads your reply in the same place, and can answer back.

![A sample app, two times. Left: the panel that the dot opens, with a message and the thing that the user pointed at. Right: the orange dot at the edge of the page, with a note that shows the reply.](docs/images/dot.png)

## What you get

- **An inbox** with filters, search, statuses, priorities, tags, private notes, bulk actions and keyboard shortcuts.
- **The dot** for web apps: one script tag, or an npm package from the release (it is not on npm). It sets no cookie and has no analytics.
- **A Swift package** with a feedback form and a list of threads, for iOS and macOS.
- **An HTTP API** with three requests, for each other platform.
- **Two canisters** on your engine: a backend and the admin UI. Calls and storage are part of the engine, so there is no extra bill.

## Install

You need a [cloud engine](https://internetcomputer.org/wiki/cloud-engines/) and a role on it. Each role (Owner, Admin or Developer) can install an app. The two ways install the same file.

**The account that installs Agora is the one that can upgrade it.** It becomes the controller of the two canisters. An engine role alone does not permit an upgrade. [Who can upgrade](#who-can-upgrade)

### Upload the bundle (no terminal)

1. Download [`agora.icp`](https://github.com/yhabib/agora/releases/latest/download/agora.icp).
2. In your engine console, open "Your apps and services" and click "Upload a bundle".
3. Drop the file on the dialog and click "Install". Keep the tab open until the dialog says that the application is live.

Then [become the first admin](#become-the-first-admin).

### Use the `icp` CLI

Install the CLI, and link it one time to the account that you use for the engine console:

```sh
npm install --global @icp-sdk/icp-cli@1.8.0
icp identity link web <name> --app <engine-console-host>
icp identity default <name>
```

- `<name>` is a name that you choose for this account, for example `my-engine`.
- `<engine-console-host>` is the address of your engine console with no `https://` and no path, for example `opencloud.org`. Another host gives you another account, and the engine refuses it.

If the CLI asks for a new sign-in later, run `icp identity reauth <name>`.

Download the bundle, unpack it, and deploy it:

```sh
curl -fsSLO https://github.com/yhabib/agora/releases/latest/download/agora.icp
mkdir agora && tar -xzf agora.icp -C agora
cd agora
icp deploy -e ic --engine <your-engine>
```

`<your-engine>` is the name of the engine in the console, for example `my-engine`. The engine ID works too. If the command does not find the engine, use `--subnet <subnet-id>` in place of `--engine`. The page "Settings" of the engine shows the two IDs.

The command prints two addresses. The admin UI is the address after `frontend:`. **Keep the folder `agora`:** `.icp/data/mappings/ic.ids.json` holds the ids of your canisters, and you need it to upgrade.

To check the download, get `SHA256SUMS` from the [release](https://github.com/yhabib/agora/releases/latest) and run `sha256sum --ignore-missing -c SHA256SUMS`.

## Become the first admin

A new install has no admin. It writes a **setup code** to the log of its backend.

1. Open the app from the engine console, and sign in with Internet Identity. The page asks for the setup code.
2. In the engine console, open the app "Agora", then the canister "Backend", then the tab "Logs". With the CLI, run `icp canister logs backend -e ic` in the folder `agora`.
3. Copy the code from the newest line that has `Setup code:`. Paste it on the page and click "Become the admin".

The code works one time. Do this soon after the install: until there is an admin, each person who can read the log can become the admin. **Each member of your engine can read the log.** A person outside your engine cannot.

A controller of the backend can also add an admin with the CLI, at any time. The page shows this command with your values in it, below "Use the icp CLI":

```sh
icp canister call -n ic <backend-id> addAdmin '(principal "<your-principal>")'
```

`<backend-id>` is the ID of the canister "Backend". [Find the IDs](#find-the-ids-of-your-canisters)

To give access to another person, add their principal in "Settings".

## Connect an app

1. In Agora, create a project for your app.
2. The page of the project shows the code for your app, with the key and the address in it. For a web app it is one script tag. It also has the code for npm, SwiftUI, HTTP and Candid. Copy it into your app.
3. Press the dot in your app and send a test. The project page shows that it arrived.

The [integration guide](docs/INTEGRATION.md) has the details for each platform, and [docs/API.md](docs/API.md) has the HTTP API.

## Work with an assistant

An assistant, for example Claude or ChatGPT, can do the daily work: read the inbox, draft the replies, and send a reply after your yes. It uses [ICP MCP](https://internetcomputer.org/icp-mcp/), a connector of the DFINITY Foundation. It acts as you, with your access.

**This is off until you turn it on.** Agora must publish one file, `/.well-known/ic-architecture`, which names your two canisters. If you publish it, you accept the [ICP MCP App Operator Terms](https://internetcomputer.org/icp-mcp/app-operator-terms/). Read them first. Only the person who operates this Agora can accept them.

To turn it on, run this in the folder `agora`, with the [CLI](#use-the-icp-cli). If you installed by upload, do the [upgrade](#upgrade) one time first: it makes this folder.

```sh
printf '{"version":"1.0.0","canisters":[{"id":"%s","name":"frontend","role":"the frontend"},{"id":"%s","name":"backend","role":"the backend","description":"Call getApiDoc() first"}]}\n' \
  "$(icp canister status frontend --id-only -e ic)" "$(icp canister status backend --id-only -e ic)" \
  > plugins/frontend/0/dirs/src/frontend/dist/.well-known/ic-architecture
icp deploy -e ic --no-create
```

Then connect your assistant:

1. Open `https://<your-agora>/.well-known/ic-architecture`. It must show your two canister IDs, not the sign-in page.
2. Add the connector `https://mcp.internetcomputer.org/mcp` to your assistant, and sign in with the Internet Identity that you use for Agora. With "Questions only" the assistant can read. To reply, it needs "Actions & questions".
3. Give it the address where you sign in to Agora, and ask: "What needs me in Agora?"

If the assistant has no access, ask it for its principal at Agora, and add that in "Settings".

To turn it off, delete the file `ic-architecture` from that folder, and run `icp deploy -e ic --no-create` again.

## Upgrade

Read the [changelog](CHANGELOG.md) first. Always upgrade with the `icp` CLI, also if you installed by upload. **Do not upload the new bundle in the console: that makes new, empty canisters.**

In the folder that contains `agora`, with the [CLI](#use-the-icp-cli):

```sh
curl -fsSLO https://github.com/yhabib/agora/releases/latest/download/agora.icp
tar -xzf agora.icp -C agora
cd agora
icp deploy -e ic --no-create
```

The data, the admins and the addresses stay. Always keep `--no-create`: if the file with your canister IDs is missing, the command stops and does not make new, empty canisters. Never use `--mode reinstall`: it deletes all data.

If your [assistant](#work-with-an-assistant) uses Agora, an upgrade in the same folder keeps that on. In a new folder, do that step again.

### Who can upgrade

Only a controller of the two canisters can upgrade them. At the start, that is the account that installed Agora:

- **By upload:** the account of your console sign-in. Link the CLI to the same sign-in.
- **With the CLI:** the account that the CLI used for the install.

An engine admin or a developer who is not a controller cannot upgrade. To permit it, a controller opens each of the two canisters in the console and adds the principal of that person in the tab "Controllers". The person gets it with `icp identity principal`.

### Find the IDs of your canisters

In the engine console, open "Your apps and services", then the app "Agora", then the tab "Canisters". Click a canister. Its page shows the ID with a copy button.

| Canister in the console | Its name in the commands |
|---|---|
| Backend | `<backend-id>` |
| Admin | `<frontend-id>` |

### If you do not have the folder

This is also the case after an install by upload. Make the folder one time, before the first upgrade, with the [two IDs](#find-the-ids-of-your-canisters):

```sh
mkdir -p agora/.icp/data/mappings
printf '{"backend":"%s","frontend":"%s"}\n' '<backend-id>' '<frontend-id>' > agora/.icp/data/mappings/ic.ids.json
```

Then run the commands of the [upgrade](#upgrade). If the command stops because of a breaking change, compare the two IDs in the file with the console first. They can be in the wrong order.

## Limits

- **No email and no push message.** You see new feedback when you open Agora, and a user sees your reply when they open your app.
- **No screenshots and no files.** The user can point at a thing in place of a picture.
- **Each project accepts 5 messages in a minute and 50 in a day**, over all its users. This is a guard against spam for small apps. [All limits](docs/API.md#limits)
- **Each admin sees all projects.** There are no other roles.
- **It is made for a cloud engine.** On a normal subnet of the Internet Computer it needs cycles, and each request costs cycles. Nobody measured that cost.
- The project is young: the version is 0.x, and one person maintains it.

## Development

```sh
git clone https://github.com/yhabib/agora
cd agora/src/frontend
npm ci
npm run dev:mock
```

This starts the admin UI with sample data and no backend. [CONTRIBUTING.md](CONTRIBUTING.md) has the full setup, the layout and the checks. [AGENTS.md](AGENTS.md) is for coding agents. [SECURITY.md](SECURITY.md) says how to report a security problem.

## License

[Apache-2.0](LICENSE). [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) lists the licenses of the software in a release.
