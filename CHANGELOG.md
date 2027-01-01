# Changelog

Each release is a git tag vX.Y.Z. The admin UI, the backend and the web SDK have the same version. The newest release comes first.

## Unreleased

## 0.1.1

Security fixes:

- **The script tag.** If a page shows HTML of its users, an image with the name `currentScript` could make the dot load a script from another address. Now the dot uses only its own script tag.
- **The email link.** The email address of a stranger could add fields, for example a hidden copy, to the draft that opens from a thread in the admin UI. Now the link has only the address.
- **Sign-out with two tabs.** After `clear()` in one tab, another open tab could write the old thread tokens back to the device. Now it does not. Two tabs also keep the new threads of each other. The integration guide says what to do when a user signs out.
- **Text in the Swift package.** The list of threads showed the last message as Markdown, so a message could have a link behind other words. Now it shows the plain text.

Changes:

- **A large half dot for a new person.** It shows in the first 5 visits, until the person opens the panel. A visit starts 8 hours or more after the last one. `intro: false` turns it off.
- **The disc.** It has the text color of the page, and it is 44 px on touch.
- **The first note has one line.** The labels `introBody` and `introBodyPointer` no longer show.
- **A new install shows the next step.** The empty inbox has one button: create the first project, or open the page of the project.
- **No network at start.** The admin UI says that it cannot reach Agora and has "Retry". It no longer shows the sign-in page to a person with a session.
- **The longest wait.** The inbox counts from the last message of the user, not from the start of the thread.
- **Inbox rows.** The second line does not repeat the title.
- **New project.** The error of an ID that is taken shows at the ID, and goes away after a change.
- **Project page.** It does not say that the project accepts feedback while the limit for a minute refuses messages. An archived project shows "Restore" one time.
- **Thread details.** Each value that the SDKs send has a label.
- **On a phone.** The full setup code is visible, and the error of a failed reply shows one time.
- **The panel of the dot.** An error goes away when the person types or points at a thing. If Agora refuses a message because of the key, the origin or an archived project, the console of the browser names the cause.
- **Deploy from the source.** `deploy/deploy.sh` no longer passes the subnet, because the CLI refuses it together with `--no-create`. `deploy/owner.sh` does not need `SUBNET`.

## 0.1.0

The first public release. You can install Agora on your own engine.

- **Install by upload.** `agora.icp` is one file. Drop it on the engine console, or deploy it with the `icp` CLI.
- **Setup code.** A new install writes a one-time code to the log of its backend. The first person who enters it becomes the admin. "Settings" adds and removes other admins.
- **One inbox for all your apps.** Each app is a project with a key. The inbox has filters, search, statuses, priorities, tags, private notes and keyboard shortcuts.
- **The dot.** A small feedback entry point for web apps, with one script tag or as an npm package. The user can point at the thing that is wrong, and reads your reply in the same place.
- **Your assistant.** With ICP MCP, an assistant can read the inbox, draft the replies, and send them after your yes. It is off until you turn it on. The README has the steps.
- **Swift package.** A client, a feedback form and a list of threads for iOS and macOS.
- **HTTP API.** An app on any platform can send feedback and read replies with three requests.
- **Release files.** The bundle, the two WASMs, the npm package of the web SDK and `SHA256SUMS`.
