# Agora public API

Client apps (iOS, macOS, web, IC apps) send feedback to Agora and read the
replies through this API. There are two ways to call it:

- **HTTP + JSON**, served by the backend canister at
  `https://<backend-canister-id>.icp.net/api/v1/…`. Works from any language or platform.
- **Candid**: `submitFeedback`, `getThread` and `postUserMessage` on the backend
  canister (see `src/backend/backend.did`). Use this from IC apps that already
  have an agent.

## Auth model

| Credential | Format | Who holds it | Grants |
|---|---|---|---|
| Project API key | `agp_` + 32 hex chars | Embedded in the client app (public, like a publishable key) | Create feedback for that project |
| Thread token | `agt_` + 48 hex chars | Returned once on submission, stored by the client app on the device | Read that one thread, post follow-ups |

Keys can be rotated from the admin UI. A rotated key stops working immediately.

## Passing credentials

> **Browsers: pass the credentials as query parameters**, e.g. `?key=agp_…` and `?token=agt_…`.
> The IC HTTP gateway answers CORS preflight requests itself, and it only allows a fixed set of
> request headers, so browsers block custom headers like `X-Agora-Key`. Native apps (iOS,
> macOS, servers) can use either the query parameters or the headers.

| | Query param | Header alternatives |
|---|---|---|
| Project API key | `?key=agp_…` | `X-Agora-Key: agp_…` or `Authorization: Bearer agp_…` |
| Thread token | `?token=agt_…` | `X-Agora-Token: agt_…` |

## Conventions

- Send request bodies as `Content-Type: application/json`, at most 16 KB.
- A JSON number has at most 32 characters, and at most 20 numbers in a body can have an exponent. Other bodies get `400 bad_request`. For a longer number in `metadata`, send a string.
- A URL has at most 8,192 characters. A longer one gets `404 not_found`.
- Timestamps are **milliseconds since the Unix epoch** (JSON numbers).
- Every response is JSON. Errors look like this:
  `{"error": {"code": "<code>", "message": "<human readable>"}}`
- CORS: every response includes `Access-Control-Allow-Origin: *`. `OPTIONS` returns
  `204` with `Access-Control-Allow-Methods: GET, POST, OPTIONS` and
  `Access-Control-Allow-Headers: Content-Type, X-Agora-Key, X-Agora-Token, Authorization`.
- If a project has `allowedOrigins`, a request that carries an `Origin` header
  not on that list is rejected with `403 origin_not_allowed`. Native apps send no `Origin`
  header and are not affected.

| Code | HTTP status | Meaning |
|---|---|---|
| `bad_request` | 400 | The JSON is malformed or a field is invalid, or a thread has no room. `message` says which. |
| `invalid_key` | 401 | The API key is missing, unknown, or rotated |
| `invalid_token` | 401 | The thread token is missing or wrong |
| `origin_not_allowed` | 403 | Origin not in the project allowlist |
| `project_archived` | 403 | The project no longer accepts feedback |
| `not_found` | 404 | Unknown route or feedback id |
| `method_not_allowed` | 405 | |
| `payload_too_large` | 413 | The request body is larger than 16 KB. A message of 5,000 emoji is too large, because most emoji use 4 bytes or more. |
| `rate_limited` | 429 | Too many requests |

## Endpoints

### `GET /api/v1/health`

→ `200 {"ok": true, "service": "agora", "version": "1"}`

### `POST /api/v1/feedback`

Credentials: `?key=agp_…` (or one of the headers listed above)

```json
{
  "kind": "bug",                    // "bug" | "feature" | "question" | "general" (default "general")
  "message": "The timer resets…",   // required, 1 to 5,000 characters (trimmed), and the full body 16 KB at most
  "title": "Timer resets",          // optional, ≤ 200
  "name": "Ana",                    // optional, ≤ 100
  "email": "ana@example.com",       // optional, ≤ 254, must contain "@"
  "userId": "user-123",             // optional, ≤ 200 — your app's own user reference
  "metadata": {                     // optional, ≤ 20 keys; key ≤ 50, value ≤ 500
    "appVersion": "1.4.2",
    "platform": "ios",
    "os": "iOS 26.1",
    "locale": "en-US"
  },
  "website": ""                     // honeypot: when non-empty, the server returns a fake 201 and stores nothing
}
```

→ `201`

```json
{ "id": 42, "token": "agt_…", "status": "new", "createdAt": 1762600000000 }
```

Store the `id` and `token` on the device. The server never returns this token again.

#### Metadata keys of the SDKs

You can send your own keys. The SDKs use these ones, so use the same names for the same data. Agora shows `about`, `aboutIn` and `screen` above the message.

| Key | Sent by | Value |
|---|---|---|
| `platform` | JS, Swift | `web`, `react-native`, `ios`, `macos`, `maccatalyst` |
| `os` | JS (browsers), Swift | For example `iOS 26.1`. Browsers hide the version of macOS and of some Android phones. Then the value is only `macOS` or `Android`. |
| `browser` | JS (browsers) | For example `Chrome 141` |
| `locale`, `timezone` | JS, Swift | For example `en-US` and `Europe/Madrid` |
| `url` | JS (browsers) | Origin and path, with no query string and no hash |
| `appVersion` | Swift. In JS, set it in `defaultMetadata`. | For example `1.4.2` |
| `build`, `bundleId`, `device` | Swift | Build number, bundle id and device model (`iPhone16,1`) |
| `viewport` | The dot | Width and height of the page in CSS px, for example `1440x900` |
| `display` | The dot | `browser`, or `installed` for an app on the home screen |
| `screen` | The dot | Name of the current screen, from `data-agora-region` or the option `screen` |
| `about` | The dot | Name of the thing that the person pointed at |
| `aboutIn` | The dot | Section of that thing, from `data-agora-region`. Not sent if it is equal to `about`. |

### `GET /api/v1/feedback/:id`

Credentials: `?token=agt_…` (or the `X-Agora-Token` header)

→ `200`

```json
{
  "id": 42,
  "projectId": "gym-tracker",
  "kind": "bug",
  "status": "inProgress",           // "new" | "planned" | "inProgress" | "done" | "declined"
  "title": "Timer resets",
  "message": "The timer resets…",
  "createdAt": 1762600000000,
  "updatedAt": 1762700000000,
  "messages": [
    { "id": 1, "author": "team", "body": "Thanks! Fixed in 1.4.3.", "createdAt": 1762650000000 },
    { "id": 2, "author": "user", "body": "Confirmed, works now", "createdAt": 1762700000000 }
  ]
}
```

`author` is `"team"` for your replies and `"user"` for the submitter's follow-ups.
Private admin notes are never exposed.
`updatedAt` is the time of the last change that the user can see: a message, or a new status or kind.
A private change (read, note, tag, priority) does not move it.

### `POST /api/v1/feedback/:id/messages`

Credentials: `?token=agt_…` (or the `X-Agora-Token` header)

```json
{ "body": "Still happening on 1.4.3" }   // 1 to 5,000 characters (trimmed), and the full body 16 KB at most
```

→ `201 { "message": { "id": 3, "author": "user", "body": "…", "createdAt": … } }`

The thread is marked unread for the admin. A user can post on threads in any
status; the admin decides what to do with it.

## Limits

- Submissions: at most 5 per minute and 50 per day per project, counted across all of its users.
- Follow-up messages: at most 20 per hour per thread, and 60 per hour per project.
- Global: at most 300 writes per minute across all projects (submissions and follow-ups, over HTTP and Candid). Reads are not limited.

Requests over a limit get `429 rate_limited`.

The minute, the hour and the day of a limit start at a full minute, a full hour and 00:00 UTC.
A deploy of the backend also starts them from 0. The project page of the admin UI shows the
submissions and the rejected requests of today. An admin can start the limits of a project from 0
there, or with the Candid method `resetLimits(projectId)`.

A thread also has a maximum size:

| Who writes | Limit | Answer over the limit |
|---|---|---|
| User | 10 messages in a row, with no reply from the team between them | `400 bad_request`: "At most 10 messages in a row. Wait for a reply from the team." |
| User | 200 messages in the thread (user and team together), or 1 MB of text | `400 bad_request`: "This thread is full. Send new feedback instead." |
| Team | 300 messages, 100 notes, or 1.5 MB of text | `#invalid` with a text that says which limit |

The text is all text of the thread in UTF-8: the messages, the notes and the metadata.
In Candid, `postUserMessage` gives `#invalid` with the same text. The code is not `rate_limited`, because a later try
does not help, and because the SDKs show the text only for `bad_request`.

## Admin access

The other methods of the backend canister are Candid only, and they need an admin. `getApiDoc()` describes them.

A new install has no admin. These methods give it the first one:

| Method | What it does |
|---|---|
| `hasAdmin()` | Gives `false` while there is no admin. Each caller can read it. |
| `claimAdmin(code)` | Makes the caller the first admin, if the setup code is correct. |
| `writeSetupCode()` | Writes the setup code to the canister log again, at most one time in a minute. The answer has no part of the code. |

- The canister makes the code after the install, from 128 random bits of the network (`raw_rand`). It writes the code only to its log, in a line that starts with `Setup code:`.
- The code works one time. After the first admin exists, `claimAdmin` and `writeSetupCode` always give `#notAuthorized`, and an upgrade makes no new code.
- A wrong code gives `#invalid("invalid setup code")`. After 5 wrong codes in a minute, a caller gets `#rateLimited`, also for the correct code. The limit is for each caller, so a stranger cannot lock out the owner.
- If there is no admin, an upgrade makes a new code, and the old code stops. Use the newest line of the log.
- Each person who can read the log of the canister can become the first admin. On a cloud engine, each member of the engine can read it.
- A controller of the canister can call `addAdmin(principal)` at any time. If there is no admin, this also stops the code.

Admins add and remove other admins with `addAdmin` and `removeAdmin`, or on the page "Settings". The last admin cannot be removed.

## Implementation notes

- `http_request` (query) answers every request with `upgrade = opt true`, so all
  HTTP traffic runs as an update call. That makes every response certified by
  consensus, which the `icp.net` gateway requires, and lets reads and writes share
  one code path. On a cloud engine, update calls cost the caller nothing.
