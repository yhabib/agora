# @agora-feedback/client

The client and the feedback dot for [Agora](https://github.com/yhabib/agora), a feedback inbox that you host yourself.
Your app sends feedback with it and shows your replies to the user. You need your own Agora install.

- Has no runtime dependencies and ships as ESM with TypeScript types.
- Runs in browsers, React Native, Node 18+, Deno and Bun. It uses the global `fetch`, and you can pass your own.
- Stores the token of each thread on the device (`localStorage`, `AsyncStorage` or your own store), so users can come back to their threads later.
- Includes the feedback dot at `@agora-feedback/client/widget`. It is plain DOM code and uses a shadow DOM.

**Is your app a web page, and do you want only the dot?** Then you do not need this package. Use [the script tag](https://github.com/yhabib/agora/blob/main/docs/INTEGRATION.md#web-the-script-tag), which your own Agora serves.

## Install

The package is not on npm at this time. Install it from a [release](https://github.com/yhabib/agora/releases) of Agora. To update it, run the command again with the version of the newer release.

```sh
npm install https://github.com/yhabib/agora/releases/download/v0.1.1/agora-feedback-client.tgz
```

From a clone of the repository, `bash scripts/pack-sdk.sh ../my-app` builds the package and installs it in an app.

## Quick start

```ts
import { createAgora } from "@agora-feedback/client";

const agora = createAgora({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…", // Project → API key in the Agora admin. This key is publishable.
  namespace: "my-app", // a fixed name, for example your project id
  defaultMetadata: { appVersion: "1.4.2" },
});

// 1. Send feedback. The receipt (id + token) is saved on the device.
const receipt = await agora.submit({
  kind: "bug", // "bug" | "feature" | "question" | "general" (default "general")
  message: "The timer resets when I lock the phone",
  email: "ana@example.com", // optional
  userId: currentUser?.id, // optional, your own reference
  metadata: { screen: "timer" }, // optional, string values
});

// 2. Later, for example when the app starts or the feedback screen opens:
const { unread, threads } = await agora.checkForReplies();
if (unread > 0) showBadge(unread);

// 3. Show a thread and let the user answer.
const thread = await agora.getThread(receipt.id);
await agora.markSeen(thread.id, thread); // clears the unread count for this thread
await agora.reply(thread.id, "Still happening on 1.4.3");
```

## API

### `createAgora(options): AgoraClient`

| Option | Default | |
|---|---|---|
| `endpoint` | required | Backend canister URL. You can include or leave out `/api/v1`. |
| `apiKey` | required | `agp_…` project key |
| `storage` | `localStorageAdapter()` if available, otherwise `memoryStorage()` | Any object with `getItem`/`setItem`. These can be sync or async. |
| `namespace` | first 12 chars of `apiKey` | Prefix for the storage key. **Set a fixed value, such as your project id, if you plan to rotate the API key.** Otherwise the stored threads stop being found after a rotation. |
| `fetch` | `globalThis.fetch` | Injected fetch |
| `timeoutMs` | `15000` | Timeout for each request. `0` turns it off. |
| `defaultMetadata` | `{}` | Merged into every submission |
| `autoMetadata` | `true` | Browsers send `platform: "web"`, `os`, `browser`, `locale`, `timezone` and `url` (origin + path only, without the query string or hash). React Native sends `platform: "react-native"`, `locale` and `timezone`. |

Metadata layers merge in this order, with later layers winning: automatic, then `defaultMetadata`, then the `metadata` of each call. Values are converted to strings, and `null`/`undefined` removes a key. The API limits are applied for you: at most 20 keys, keys up to 50 characters, values up to 500. When there are too many keys, the most specific ones are kept.

### `AgoraClient`

| Method | Returns | |
|---|---|---|
| `submit(input, { signal }?)` | `AgoraReceipt` | Sends feedback and stores `{ id, token, kind, title, createdAt, lastSeenAt }` |
| `getThread(id, { token?, signal? }?)` | `AgoraThread` | Uses the stored token unless you pass `token` |
| `reply(id, body, { token?, signal? }?)` | `AgoraMessage` | Posts a follow-up from the user |
| `listMyThreads({ signal }?)` | `AgoraThreadSummary[]` | Fetches all stored threads in parallel, newest first, each with an `unreadCount`. Threads that were deleted on the server are removed from storage. Throws only if every fetch failed. |
| `checkForReplies({ signal }?)` | `{ unread, threads }` | `listMyThreads()` plus the total unread count |
| `markSeen(id, thread?)` | `void` | Marks the team replies in this thread as seen. Pass the thread you just showed to skip a request. |
| `getReceipts()` | `AgoraReceipt[]` | The stored receipts. No network request. |
| `forget(id)` / `clear()` | `void` | Remove threads from this device. The feedback stays in Agora. |

"Unread" means team messages whose `createdAt` is newer than the newest team message the user had when `markSeen` was called. Server timestamps are used for this, so the device clock doesn't matter.

### Errors

Every failure throws an `AgoraError` with a `code`, an HTTP `status` (`0` when no response arrived) and a `retryable` getter.

| `code` | When |
|---|---|
| `bad_request`, `invalid_key`, `invalid_token`, `origin_not_allowed`, `project_archived`, `not_found`, `method_not_allowed`, `payload_too_large`, `rate_limited` | Returned by the API (see the [API reference](https://github.com/yhabib/agora/blob/main/docs/API.md)) |
| `no_token` | No stored token for this thread, and none was passed |
| `network_error` | Offline, DNS, CORS or TLS failure |
| `timeout` | No answer within `timeoutMs` |
| `aborted` | Your `AbortSignal` fired |
| `invalid_response` | The response was not the documented JSON |
| `http_error` | A non-2xx response without an error envelope, such as a gateway 5xx |

```ts
import { AgoraError } from "@agora-feedback/client";

try {
  await agora.submit({ kind: "bug", message });
} catch (e) {
  if (e instanceof AgoraError && e.code === "rate_limited") toast("Too many messages. Try again later.");
  else if (e instanceof AgoraError && e.retryable) toast("Couldn't send. Try again?");
  else throw e;
}
```

## React

**With the dot, you do not need this hook.** Use `data-agora-open`, `[data-agora-unread]` or `onUnreadChange` of the [widget](#drop-in-widget). The hook is a recipe for your own UI only. If you use the two, the app makes more requests, and the count of the hook does not change when the person reads a reply in the panel.

The package does not export the hook. Copy it into your app. The sample is for Vite, and it reads two values from the file `.env`:

```sh
VITE_AGORA_URL=https://<your-backend>.icp.net
VITE_AGORA_KEY=agp_…
```

If a value is missing, `createAgora` throws an error and the page is blank.

```tsx
import { useCallback, useEffect, useState } from "react";
import { createAgora, type AgoraThreadSummary } from "@agora-feedback/client";

export const agora = createAgora({
  endpoint: import.meta.env.VITE_AGORA_URL,
  apiKey: import.meta.env.VITE_AGORA_KEY,
  namespace: "my-app", // keeps the stored threads after a key rotation
});

export function useAgoraThreads() {
  const [threads, setThreads] = useState<AgoraThreadSummary[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await agora.checkForReplies();
      setThreads(res.threads);
      setUnread(res.unread);
      setError(null);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [refresh]);

  const markSeen = useCallback(async (id: number) => {
    const t = threads.find((x) => x.id === id);
    await agora.markSeen(id, t);
    await refresh();
  }, [threads, refresh]);

  return { threads, unread, loading, error, refresh, markSeen };
}

export function FeedbackBadge({ unread }: { unread: number }) {
  return unread > 0 ? <span className="badge">{unread}</span> : null;
}
```

Each call of the hook makes one request for each stored thread. So call it in one component, and give the values to the other components: `<FeedbackBadge unread={unread} />`.

## React Native

```ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAgora } from "@agora-feedback/client";
import { Platform } from "react-native";
import * as Application from "expo-application";

export const agora = createAgora({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  namespace: "my-app",
  storage: AsyncStorage, // already matches the AgoraStorage shape
  defaultMetadata: {
    platform: Platform.OS, // overrides the automatic "react-native"
    os: `${Platform.OS} ${Platform.Version}`,
    appVersion: Application.nativeApplicationVersion ?? "",
  },
});
```

`AsyncStorage` is not encrypted. If your threads might be sensitive, use an adapter backed by `expo-secure-store` or the Keychain. Anything with `getItem`/`setItem` works.

## Node / Deno / server-side

```ts
import { createAgora, memoryStorage } from "@agora-feedback/client";

const agora = createAgora({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  storage: memoryStorage(),
});
await agora.submit({ kind: "general", message: "Nightly job failed", metadata: { job: "sync" } });
```

## Drop-in widget

```ts
import { mountAgoraWidget } from "@agora-feedback/client/widget";

const widget = mountAgoraWidget({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  namespace: "my-app",
  teamName: "My team",
  accentColor: "#0f6b4f",
});
```

This adds the **edge mark**: a small half dot at the right edge of each screen. It is the same in each app that uses Agora. For a new person, the half dot is large in the first 5 visits, or until the person opens the panel. A visit starts 8 hours or more after the last one.

- A press on the dot opens a panel with a kind, a message field and an optional email. Below 600 px wide, the panel is a bottom sheet.
- "Point at it" lets the person press the thing that they mean. The app does not get that press. With a mouse, the person can also drag the dot to the thing.
- "What is sent with it" shows each value that goes with the message.
- The dot turns orange for a new reply, and a note shows the reply one time. The "Messages" tab shows after the first message. A thread has a reply field.
- The dot is away while the person types in the app, when the app has the full screen, and in print.
- `Alt+Shift+F` (`⌥⇧F` on a Mac) opens and closes the panel. `⌘/Ctrl+Enter` sends. `Esc` closes.
- The text stays until a send succeeds.
- The panel also works over an open modal `<dialog>` of the app.

### Give people a second way in

The person can hide the dot from the menu of the panel. So add a row to your settings or your menu:

```html
<button data-agora-open>Feedback</button>
<style>
  [data-agora-unread]:not([data-agora-unread="0"])::after {
    content: ""; display: inline-block; width: 8px; height: 8px; margin-left: 6px; border-radius: 50%; background: #c2410c;
  }
</style>
```

The widget finds each `data-agora-open`, also one that comes later. It sets `data-agora-unread` to the number of new replies, and adds that number to the accessible name. For an element in a shadow root, call `widget.bind(element)`. `agoraMarkSvg` is the icon of the dot as an SVG string.

### Attributes for your HTML

| Attribute | |
|---|---|
| `data-agora-open` | This element opens the panel. |
| `data-agora-label="Rest timer"` | The name of this thing in the point step. |
| `data-agora-region="Workout"` | The name of this screen or section. |

### Options

All options of `createAgora` work here too, or pass your own `client`.

| Option | Default | |
|---|---|---|
| `launcher` | `"edge"` | `"pill"` is a button with a label in the corner. `"icon"` is a 44 px circle. |
| `edge` | `"right"` | Side of the edge mark. Use `"left"` only if the right edge has a control. |
| `at` | `62` | Height of the edge mark in percent, 40 to 75 |
| `theme` | `"auto"` | `"light"`, `"dark"`, or `"auto"`: as the page is, not as the system is. The widget reads the background of the page. |
| `accentColor` | the text color | Send button and pill. The widget picks a text color with 4.5:1 contrast. |
| `radius` | `"pill"` | Corner radius of the controls and the pill in px, or `"pill"` |
| `panelRadius` | `16` | Corner radius of the panel in px |
| `fontFamily` | system font | `"inherit"` uses the font of your page. |
| `position`, `offset` | `"bottom-right"`, `{ x: 20, y: 20 }` | Place of the pill. `"bottom-left"` also puts the edge mark at the left. |
| `teamName` | `"Team"` | The name on your replies |
| `labels` | English | Your own texts |
| `kinds` | all four | The kinds that the person can pick, in order |
| `showEmail` | `true` | The link to the email field |
| `userId` | | Your own reference, sent with each message |
| `point` | `"controls"` | What the point step can name. `"labels"`: only a `data-agora-label`. `false`: no point step. |
| `screen` | first visible `data-agora-region` | A function that returns the name of the current screen |
| `shortcut` | `"Alt+Shift+F"` | `false` turns it off. |
| `intro` | `"auto"` | The large half dot for a new person, and the first note next to it, one time on each device. `"manual"`: the note shows only with `introduce()`. `false`: no large half dot and no note. |
| `hidden` | `false` | Start with the dot hidden. `open()`, the shortcut and `data-agora-open` still work, and `onUnreadChange` still reports a reply. |
| `replies` | `true` | `false` shows the form only. |
| `replyCheckIntervalMs` | `300000` | Shortest time between two automatic checks for replies, also across page loads |
| `container` | `document.body` | Element to mount into |
| `onSubmitted`, `onError`, `onUnreadChange`, `onStateChange` | | Callbacks |

The widget checks for replies 600 ms after mount, when the panel opens, and when the tab becomes visible. Each check makes one request for each stored thread, so a check waits until `replyCheckIntervalMs` is over, also after a reload. These cases do not wait:

- The first time that the panel opens on a page before a check.
- A page load while a reply waits, or after a check that missed a thread.
- `refresh()`. Use it in a test to see a new reply at once.

A device without a thread makes no request.

### Methods

| Method | |
|---|---|
| `open(target?)` | `"new"`, `"messages"` or `{ threadId }` |
| `close()`, `destroy()` | |
| `point()` | Starts the point step. |
| `introduce()` | Shows the first note now, if it did not show before on this device and the person did not open the panel. With `intro: false` it does nothing. |
| `setHidden(hidden)` | Hides or shows the dot, for example in a game. This is not stored. A new reply does not show the dot: it waits until `setHidden(false)`. |
| `bind(element)` | Makes an element open the panel. Returns a function that removes the binding. |
| `refresh()` | Checks for replies now. Resolves with the unread count. |
| `state`, `unreadCount`, `client` | |

### React and Svelte

Mount one time in the root component, and destroy on cleanup. A page has one dot: a second `mountAgoraWidget` destroys the first widget. If your code also sends feedback, make one client and give it to the widget:

```tsx
import { useEffect } from "react";
import { createAgora } from "@agora-feedback/client";
import { mountAgoraWidget } from "@agora-feedback/client/widget";

const agora = createAgora({
  endpoint: import.meta.env.VITE_AGORA_URL,
  apiKey: import.meta.env.VITE_AGORA_KEY,
  namespace: "my-app",
  defaultMetadata: { appVersion: "1.4.2" },
});

export function App() {
  useEffect(() => {
    const widget = mountAgoraWidget({ client: agora, teamName: "My team" });
    return () => widget.destroy();
  }, []);

  return <button data-agora-open>Feedback</button>;
}
```

If you pass `client`, the options of `createAgora` in the call of the widget have no effect.

```svelte
<script>
  import { onMount } from "svelte";
  import { mountAgoraWidget } from "@agora-feedback/client/widget";
  onMount(() => {
    const widget = mountAgoraWidget({ endpoint, apiKey, namespace: "my-app" });
    return () => widget.destroy();
  });
</script>
```

### Spanish

```ts
import { es } from "@agora-feedback/client/locales/es";

mountAgoraWidget({ endpoint, apiKey, labels: es });
```

### Privacy

The panel shows the full list of the data before the person sends it. The widget adds these keys to the automatic metadata of the client:

| Key | |
|---|---|
| `viewport`, `display` | Size of the page, and `browser` or `installed`. Not with `autoMetadata: false`. |
| `screen` | Name of the screen |
| `about`, `aboutIn` | Name of the thing that the person pointed at, and its section |

- The point step sends a name, never a value that the person typed and never the text of your content.
- The label of a button or a link can hold private data, for example the name of a child. Then use `point: "labels"`, or put a `data-agora-label` on it.
- To send no page address, use `defaultMetadata: { url: null }`.

### Content Security Policy

`script-src 'self'` and `style-src 'self'` are sufficient, because the widget uses a constructed style sheet. Add the Agora endpoint to `connect-src`. The panel is a second file that loads when it is necessary. Your bundler puts it with the files of your app.

The form includes a hidden honeypot field (`website`). When a bot fills it in, the server answers with a fake success and stores nothing.

## Notes

- **Credentials go in the query string** (`?key=agp_…`, `?token=agt_…`), not in the `X-Agora-*` headers. The IC HTTP gateway answers CORS preflights itself and doesn't allow custom request headers, so browsers would block them. Requests send only `Accept` and `Content-Type: application/json`.
- **The API key is public.** It only lets someone create feedback for your project. To limit which sites can use it, set the project's allowed origins in the Agora admin. Never put secrets in `metadata`.
- **Thread tokens are like passwords for one thread.** Anyone with the token can read that thread and post to it. They are stored in plain `localStorage` by default.
- **Limits:** a project accepts 5 submissions per minute and 50 per day, across all of its users. A thread accepts 20 follow-ups per hour, and a project 60 per hour. Requests over these limits get `rate_limited`. A user can send 10 follow-ups in a row with no reply from the team, and a thread holds 200 messages or 1 MB of text. Then a follow-up gets `bad_request`, and `message` says what the user must do. See [all limits](https://github.com/yhabib/agora/blob/main/docs/API.md#limits).

## Development

```sh
npm install
npm test        # vitest
npm run build   # tsc → dist/, then a check of the sizes
```

## License

[Apache-2.0](https://github.com/yhabib/agora/blob/main/LICENSE)
