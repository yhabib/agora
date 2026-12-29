import Text "mo:core/Text";
import Validation "../lib/Validation";

/// Agent-facing API guide (service discoverability, ICP MCP). Keep in sync with backend.did.
mixin () {
  /// Markdown guide to the API's behavior: auth, units, irreversible calls.
  public query func getApiDoc() : async Text {
    "# Agora API\n\n" #
    "Agora is a feedback back-office. Client apps submit feedback per **project** (one per app); " #
    "admins triage it and reply, and the submitter reads replies through a per-thread token.\n\n" #

    "## Auth\n" #
    "- **Admin methods** (everything except `submitFeedback`, `getThread`, `postUserMessage`, `whoami`, `getApiDoc`, " #
    "`hasAdmin`, `claimAdmin`, `writeSetupCode`, `http_request*`) require a signed, non-anonymous caller in the admin set; otherwise they return `#err(#notAuthorized)`.\n" #
    "- Call `whoami()` first: `isAdmin = false` means the caller cannot use admin methods. Only an existing admin " #
    "or a controller can call `addAdmin`.\n" #
    "- `hasAdmin()` is false on a new install. The canister then writes a one-time setup code to its log, and the person " #
    "who enters it in the admin UI becomes the first admin (`claimAdmin(code)`). `writeSetupCode()` writes the code to the " #
    "log again. With an admin, `claimAdmin` and `writeSetupCode` always return `#err(#notAuthorized)`.\n" #
    "- `submitFeedback(apiKey, …)` needs a project's publishable API key (`agp_` + 32 hex). It can only create feedback.\n" #
    "- `getThread` / `postUserMessage` need the thread token (`agt_…`) returned once by `submitFeedback`.\n\n" #

    "## Units and formats\n" #
    "- All timestamps (`createdAt`, `updatedAt`, `lastActivityAt`, `lastFeedbackAt`, `limitedUntil`) are **nanoseconds** since the Unix epoch.\n" #
    "- `updatedAt` is the last change that the submitter can see: a message, a status or a kind. `lastActivityAt` is the " #
    "last message, or the submission.\n" #
    "- `Project.apiKey` is the key client apps embed. `Project.id` is a slug: 2–40 chars, lowercase letters, digits, dashes.\n" #
    "- `CreateProjectInput.color` must be one of: " # Validation.colors.values().join(", ") # ".\n" #
    "- `allowedOrigins`: up to 10 `http(s)://` origins of the client app's **frontend**. Enforced only for browser HTTP " #
    "requests (the `Origin` header); empty means any origin. Not applied to Candid calls.\n" #
    "- `listFeedback`: `limit = 0` means 50; max 100. Page with `offset`; `total` is the full match count.\n" #
    "- Message `author`: `#admin` is the team, `#user` the submitter.\n\n" #

    "## Daily work\n" #
    "- \"Needs you\" is `unread`. It is true after a submission or a user message, and false after `reply` or " #
    "`markRead(id, true)` (\"handled\"). A status change or a note does not clear it.\n" #
    "- To list what needs you, call `listFeedback`. These 11 fields are required:\n\n" #
    "```candid\n" #
    "(record { unreadOnly = true; openOnly = false; sort = variant { activity }; limit = 50 : nat; offset = 0 : nat; " #
    "projectId = null; status = null; kind = null; priority = null; tag = null; search = null })\n" #
    "```\n\n" #
    "- `openOnly` means the status `new`, `planned` or `inProgress`. For `done` and `declined`, add the optional field " #
    "`closedOnly = opt true`. `tag` is one full tag.\n" #
    "- `search` finds a text in the title, message, name, email, user ID, tags and public messages, in any letter " #
    "case. It does not read notes or metadata.\n" #
    "- If your actions change which feedback the filter gives, read from `offset = 0` again.\n" #
    "- `listFeedback` gives only the first 200 characters of a message (`preview`). `getFeedback(id)` gives the full " #
    "message, the replies and the notes.\n" #
    "- To read more than one thread, call `getFeedbackMany(vec { 41; 42 })` with at most 20 ids, not `getFeedback` for " #
    "each one. `items` has the threads, `missing` the ids that do not exist. If `rest` is not empty, the answer was full: " #
    "call again with those ids.\n" #
    "- `listProjects` gives the counts of each project: `unreadCount` needs you, `waitingCount` is open and needs nothing " #
    "from you now, and `lastFeedbackAt` is the time of the newest feedback.\n" #
    "- `updateFeedback(id, patch)` changes the fields that are not `null`. `priority = null` keeps the priority, " #
    "`priority = opt null` clears it. `tags = opt vec { … }` replaces all tags (at most 10, each 1–30 characters).\n" #
    "- `bulkUpdate(ids, patch)` takes at most 1000 ids and sets only `status` and `read`. It skips an unknown id with " #
    "no error, and returns the number of updated threads.\n" #
    "- `updateProject` replaces all 4 fields. Read `listProjects` first, and send the values that must stay.\n" #
    "- Limits: a reply or a note has 1–5000 characters, a project name 1–60, a project description at most 280. " #
    "A thread has at most 300 messages, 100 notes and 1.5 MB of text. Over a limit, the method returns `#err(#invalid(text))`.\n" #
    "- Rate limits of a project: 5 submissions each minute, 50 each day (from 00:00 UTC), 60 user messages each hour. " #
    "`Project.submissionsToday` and `rejectedToday` show the use. `limitedUntil` is not `null` if the project accepts no " #
    "submissions until that time. `resetLimits(projectId)` starts all its limits from 0. Before you call it, look at the " #
    "newest feedback: if it is spam, tell the admin about `rotateProjectKey` or `allowedOrigins`.\n" #
    "- The submitter can add 10 messages in a row before a reply, and 200 messages or 1 MB of text in a thread.\n\n" #

    "## Side effects\n" #
    "- `reply(id, body)` posts a message the **submitter sees** in their app. It also marks the thread read. " #
    "Use `addNote` for private notes the submitter never sees.\n" #
    "- The submitter also sees the status, so a status change is public.\n" #
    "- Draft a reply and show it to the admin. Call `reply` only after the admin approves the text, " #
    "unless the admin asked you to send without a review.\n" #
    "- `getFeedback` and `getFeedbackMany` do not mark feedback read; `markRead` / `bulkUpdate` do.\n" #
    "- `setProjectArchived(id, true)` makes new submissions for that project fail; existing threads stay readable.\n\n" #

    "## Irreversible\n" #
    "- `deleteProject(id)` deletes the project, its API key and **all of its feedback**. Prefer `setProjectArchived`.\n" #
    "- `deleteFeedback(id)` and `deleteNote` cannot be undone.\n" #
    "- `rotateProjectKey(id)` invalidates the old API key immediately, so apps still shipping the old key stop " #
    "submitting. Existing thread tokens keep working.\n" #
    "- `removeAdmin` revokes access (the last admin cannot be removed).\n\n" #

    "## Onboarding an app\n" #
    "1. `createProject({ id; name; description; color; allowedOrigins })` and read `apiKey` from the result.\n" #
    "2. The app submits with that key, over HTTP (`POST https://<this-canister>.icp.net/api/v1/feedback?key=…`) " #
    "or Candid (`submitFeedback`).\n" #
    "3. The app reads the thread and its replies with `GET /api/v1/feedback/:id?token=…`, and the submitter answers " #
    "with `POST /api/v1/feedback/:id/messages?token=…`. The token is the one that the submission returned. " #
    "In HTTP answers, times are milliseconds and `author` is `team` or `user`.\n";
  };
};
