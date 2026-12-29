# Changelog

Each release is a git tag vX.Y.Z. The admin UI, the backend and the web SDK have the same version. The newest release comes first.

## Unreleased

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
