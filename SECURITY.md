# Security

## Report a problem

Do not open a public issue for a security problem. Use the private form of GitHub: [Report a vulnerability](https://github.com/yhabib/agora/security/advisories/new).

Say what an attacker can do, and the steps to see it. Do not test on an install that is not yours. You can test on a local network (see [CONTRIBUTING.md](CONTRIBUTING.md)).

One person maintains this project, in their free time. There is no fixed time for an answer and no reward.

## Versions

Only the newest release gets fixes. To get a fix, upgrade your install (see [README.md](README.md#upgrade)).

## What protects your data

- **Admins.** Each admin call checks the principal of the caller. An install with no admin accepts a setup code from its log, one time.
- **Project key (`agp_…`).** It is public: it is in the code of your app. It can only create feedback. Anyone who has it can send spam, up to the limits. You can rotate it, and you can limit the web origins.
- **Thread token (`agt_…`).** It is a secret of the user, on their device. It opens one thread. The SDK for web keeps it in `localStorage`, and the Swift package can keep it in the Keychain.
- **Text of users.** The admin UI shows it as text, never as HTML.

## What you must know

- The feedback is in the memory of your canister, and it is not encrypted there. The operators of the machines of your engine could read it. Do not ask users for secrets.
- `Origin` is a check for browsers only. A script outside a browser can send any `Origin`.
- The limits protect the canister, not one user: one person can use the budget of a project for a day (see [docs/API.md](docs/API.md#limits)).
- The thread tokens stay on the device after a user signs out of your app. On a shared device, your app must remove them (see [docs/INTEGRATION.md](docs/INTEGRATION.md#when-the-user-signs-out)).
- Each controller of the backend canister can replace its code and can add an admin.
