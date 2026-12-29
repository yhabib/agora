import { REPO } from "../lib/links";

/** The copy of the landing page. `docs/DESIGN.md` has its rules. */

/** The site URL, with no slash at the end. A build with no address writes `llms.txt` with this pattern. */
const SITE = __SITE_URL__ || "https://<frontend-canister-id>.icp.net";

export const LEAD =
  "Your users press a small dot at the edge of your app and tell you what is wrong. You answer from one inbox, for all your apps, or your assistant drafts and you approve. The answer comes back to the same dot. No email.";

/** The 4 steps of the demo. Each one has the request that a real app or the real inbox sends. */
export const STEPS = [
  { text: "A user presses the dot and writes.", request: "POST /api/v1/feedback" },
  { text: "The message lands in your inbox, under Needs you.", request: "listFeedback" },
  { text: "You answer, or your assistant drafts and you approve.", request: "reply" },
  { text: "The dot turns orange. The user reads your answer in the app.", request: "GET /api/v1/feedback/:id" },
];

export const NAV = [
  { text: "Assistant", target: "#agents" },
  { text: "The dot", target: "#why" },
  { text: "How it works", target: "#how" },
  { text: "Install", target: "#install" },
];

export const WHY = {
  title: "Each message gets an answer.",
  text: "Feedback comes by email, in store reviews and in chats. It is easy to lose a message there, and then a user waits for an answer that never comes. Agora gives the user one place to write, and the answer comes back to that place.",
  line: "That place is a dot with three shapes.",
  shapes: [
    {
      title: "Feedback is here.",
      text: "A gray half dot in the right edge, at the same place on each screen. It does not move, and it does not blink.",
    },
    {
      title: "You are on it.",
      text: "A press opens the sheet. The user writes, or points at the thing that is wrong. No account and no email address.",
    },
    {
      title: "A reply waits.",
      text: "The dot comes out of the edge, in orange. Orange has one meaning, for the user and for you: it is your turn.",
    },
  ],
};

export const HOW = {
  title: "How it works.",
  text: "Three HTTP requests from the app. One inbox for you. No server of yours between them.",
  detail:
    "Agora runs on the Internet Computer, a public network that hosts apps. The app talks to Agora directly. You sign in with Internet Identity, the sign-in of that network.",
  facts: [
    {
      term: "Where it runs",
      text: "In two canisters on the Internet Computer. A canister is one program on that network. Consensus certifies each API response.",
    },
    { term: "Keys", text: "Each app has its own key. The key can create feedback, and nothing more. You can rotate it." },
    {
      term: "What the dot sends",
      text: "The message, the thing that the user pointed at, the page address, the screen name, and browser details such as the system, the window size, the language and the time zone. The sheet shows the full list before the send.",
    },
    {
      term: "Your look",
      text: "The sheet takes the accent color, the corners and the font of your app. The dot is the same in each app.",
    },
    {
      term: "Packages",
      text: "The dot is the web widget. The Swift package has a button and a sheet. The two are in the repository, not in a public registry.",
    },
    {
      term: "Not in Agora",
      text: "No email, no push message, no attachments and no webhooks. The answer shows up in the app.",
    },
  ],
};

/** In `line`, the text between two backticks is code. */
export const AGENTS = {
  title: "Ask in your own words.",
  text: "Agora is on ICP MCP, the connector that lets an assistant use apps on the Internet Computer. Give your assistant the address of Agora one time. It signs in as you, and it reads the guide that Agora publishes for assistants. You need no prompt.",
  address: SITE.replace("https://", ""),
  says: [
    {
      text: "What needs me in Agora?",
      line: "It reads the inbox of all your apps with `listFeedback`. It changes nothing.",
    },
    {
      text: "Draft the replies.",
      line: "It reads each thread and shows you one draft for each. `reply` is the one call that a user sees, so it comes last.",
    },
    {
      text: "Set up Agora for my new app, Trail Notes.",
      line: "It makes the project with `createProject` and gives you the key for the app.",
    },
  ],
  /** `getApiDoc` in `src/backend/mixins/Docs.mo`, "Side effects", must say the same. */
  guide: "The guide tells the assistant to show you each draft, and to send a reply only after your yes.",
};

/** What an assistant must know before it acts. Only `/llms.txt` has this list. */
const FOR_ASSISTANTS = [
  "This Agora is a private feedback inbox. It has no open sign-up. If your user is not an admin, say so and stop.",
  `Agora is open source. If your user wants their own Agora, the install guide is at ${REPO}.`,
  `To read or answer the inbox, you need the ICP MCP connector, and this site must publish /.well-known/ic-architecture. If you get an HTML page there, it is off. The README of Agora has the steps to turn it on.`,
  `With the connector, open the app at ${__SITE_URL__ || "the address of this file"}. Call getApiDoc() on the backend canister before each other call.`,
  "A user of an app sees each reply(). Show the draft to your user, and send it only after your user says yes. Use addNote() for a private note.",
  "Do not delete a project, feedback or a note, and do not rotate a key, unless your user asks for that exact action.",
  "To add feedback to an app, use the HTTP API below. You need the endpoint and a project key. An admin makes the key with createProject().",
  "HTTP times are milliseconds. Candid times are nanoseconds.",
];

/** The admin methods. Only `/llms.txt` has this list. */
const METHODS = [
  "Read: `listFeedback`, `getFeedback`, `getStats`, `listProjects`",
  "Answer: `reply` (the user sees it), `addNote` (only you see it)",
  "Triage: `updateFeedback`, `markRead`, `bulkUpdate`, `createProject`",
  "Guard: `getApiDoc` tells the assistant which calls it cannot undo",
];

export const CODING = {
  title: "Your coding agent adds Agora to an app.",
  /** The text of the link to `/llms.txt` is a part of this text. */
  text: "An app talks to Agora with 3 HTTP requests. The contract is in /llms.txt, which is this page for a machine. An agent with the connector can also create the project and take its key.",
  brief: `Add feedback to this app with Agora.
Read the HTTP contract at ${SITE}/llms.txt
Create a project for this app in Agora with ICP MCP, and use its key. If you cannot, ask me for the key and the endpoint.`,
  full: {
    summary: "No connector? Give the agent the full contract.",
    text: "Write the endpoint and the key of your project. The text below then holds all that the agent needs. The page does not store the two values and does not send them.",
  },
};

export const ENDPOINT = "https://<backend-canister-id>.icp.net";
export const KEY = "agp_…";

/**
 * The contract of `docs/API.md`. A coding agent follows it with no other source, so each line must agree with
 * `src/backend/lib/Http.mo`, `Public.mo`, `Validation.mo` and `RateLimit.mo`.
 */
const requests = (endpoint: string, key: string) => [
  {
    title: "Send feedback",
    text: `POST ${endpoint}/api/v1/feedback?key=${key}
Content-Type: application/json
Body: { "kind": "bug" | "feature" | "question" | "general", "message": "1 to 5000 characters" }
Optional fields: "title" (200 characters at most), "name" (100), "email" (254, with an "@"), "userId" (200), and "metadata" (20 text pairs at most, for example appVersion, platform, os, locale; a key has 50 characters at most, a value 500).
Answer 201: { "id": 42, "token": "agt_…", "status": "new", "createdAt": 1762600000000 }
Save the id and the token on the device. The server does not return the token again.`,
  },
  {
    title: "Read the thread and the replies",
    text: `GET ${endpoint}/api/v1/feedback/{id}?token={token}
Answer 200: { "id", "projectId", "kind", "status", "title", "message", "createdAt", "updatedAt", "messages": [ { "id", "author": "team" | "user", "body", "createdAt" } ] }
"message" is the first message of the user. "messages" has only the messages after it, the oldest first.
"status" is "new", "planned", "inProgress", "done" or "declined". Times are milliseconds.`,
  },
  {
    title: "Let the user answer back",
    text: `POST ${endpoint}/api/v1/feedback/{id}/messages?token={token}
Content-Type: application/json
Body: { "body": "1 to 5000 characters" }
Answer 201: { "message": { "id", "author": "user", "body", "createdAt" } }
The user can answer in each status.`,
  },
];

const RULES = [
  "In a browser, pass the key and the token as query parameters, not as headers.",
  "A request body is 16 KB at most.",
  'An error is { "error": { "code", "message" } }. For 400 "bad_request", the message says what is wrong. For 429 "rate_limited", tell the user to try again later. For 403 "project_archived", hide the form.',
  '401 "invalid_key" means that the project key is wrong. 403 "origin_not_allowed" means that the project does not permit the origin of this website. If a thread gives 404 "not_found" or 401 "invalid_token", remove it from the device.',
  "Limits: 5 new messages each minute and 50 each day for one project. 20 follow-ups each hour for one thread, 60 for one project, and 10 in a row before the team replies.",
  "Do not check for replies in a loop. Check when the app starts and when the user opens the feedback view.",
];

const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n");

/** The prompt for a coding agent. */
export function codingPrompt(endpoint: string, key: string): string {
  return `Add a feedback button to this app. It sends the feedback to Agora over HTTP. Use no package.

Endpoint: ${endpoint}
Project key: ${key}
The key is public. It can create feedback, and nothing more.

${requests(endpoint, key)
  .map(({ title, text }, i) => `${i + 1}. ${title}\n${text}`)
  .join("\n\n")}

Rules
${list(RULES)}

Build
- A "Feedback" button that matches the look of this app.
- A form with the kind, the message and a "Send" button. After a 201, show "Sent. Thank you."
- A list of the messages that this device sent, each with its status and its replies.
- A badge on the button when a thread has a team message that the user did not see.
- A reply field in each thread.

Test: send one message, then read it with its token.`;
}

export const ACCESS = {
  title: "Run your own Agora.",
  text: "Agora is open source. Anyone can install it on their own cloud engine: two canisters, and no server to operate. The feedback stays on your engine.",
  button: "Install Agora",
  /** A link at the end of the lead. */
  link: "Install it on your own engine.",
  private: "This one is the private inbox of its maker. It has no open sign-up.",
};

export const SIGN_IN = {
  title: "Are you an admin of this one?",
  button: "Sign in with Internet Identity",
  hint: "Passkeys, Google, Apple or Microsoft. No passwords.",
  noAccess: "No access? Agora shows the principal of your sign-in. It is a long ID. Send it to an admin.",
};

/** The text of `/llms.txt`: this page as Markdown. The build writes it, and the page does not load it. */
export function llms(): string {
  const block = (text: string) => "```text\n" + text + "\n```";
  return `# Agora

> ${LEAD}

## If you are an assistant

${list(FOR_ASSISTANTS)}

## What a user sees

${WHY.shapes.map(({ title, text }) => `### ${title}\n\n${text}`).join("\n\n")}

## How it works

${STEPS.map(({ text, request }, i) => `${i + 1}. ${text} Request: \`${request}\``).join("\n")}

${HOW.text}

${HOW.detail}

## HTTP API

The endpoint is \`${ENDPOINT}\`. ${__SITE_URL__ && `The id of the canister \`backend\` is in /.well-known/ic-architecture, if this site publishes it. `}The project key starts with \`agp_\`. An admin of Agora gives you the two values. The key is public. It can create feedback, and nothing more.

${requests(ENDPOINT, KEY)
  .map(({ title, text }) => `### ${title}\n\n${block(text)}`)
  .join("\n\n")}

### Rules

${list(RULES)}

## Brief for a coding agent

${block(CODING.brief)}

${CODING.full.summary}

${block(codingPrompt(ENDPOINT, KEY))}

## Things that an admin can say, with the connector

${list(AGENTS.says.map(({ text, line }) => `"${text}" ${line}`))}

### Methods

${list(METHODS)}

## Facts

${list(HOW.facts.map(({ term, text }) => `${term}: ${text}`))}

## Access

This Agora is private. It has no open sign-up. An admin signs in with Internet Identity${__SITE_URL__ && ` at ${SITE}`}. If the identity has no access, Agora shows its principal, and an admin can add it.
`;
}
