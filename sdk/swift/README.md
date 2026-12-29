# AgoraFeedback (Swift)

The Swift client for [Agora](https://github.com/yhabib/agora), a feedback inbox that you host yourself.
Your iOS or macOS app sends feedback with it and shows your replies to the user. You need your own Agora install.

- Supports iOS 16+ and macOS 13+, has no dependencies, and uses async/await.
- `AgoraClient` is an actor that wraps the HTTP API.
- Thread tokens are stored in the **Keychain**.
- SwiftUI views are included: `AgoraFeedbackButton`, `AgoraFeedbackSheet`, `AgoraFeedbackForm` and `AgoraThreadsView`.
- The core (client, models, errors) also builds on Linux. The SwiftUI and Keychain code is compiled only where those frameworks exist.

## Installation

**Xcode:** File → Add Package Dependencies… → `https://github.com/yhabib/agora` → keep the dependency rule **Up to Next Major Version** with `0.1.0` → add the **AgoraFeedback** library to your app target.

**Package.swift:**

```swift
dependencies: [
    .package(url: "https://github.com/yhabib/agora", from: "0.1.0"),
],
targets: [
    .target(name: "MyApp", dependencies: [
        .product(name: "AgoraFeedback", package: "agora"),
    ]),
]
```

The package has the version of Agora, because it is in the same repository. The file `Package.swift` in the root of the repository points at `sdk/swift/Sources/AgoraFeedback`.

## Setup

Create one client and share it across your app:

```swift
import AgoraFeedback
import Foundation

extension AgoraClient {
    static let shared = AgoraClient(
        endpoint: URL(string: "https://<your-backend>.icp.net")!,
        apiKey: "agp_…", // Project → API key in the Agora admin. This key is publishable.
        store: .keychain(namespace: "my-app") // a fixed name, for example your project id
    )
}
```

The fixed namespace keeps the stored threads after a rotation of the API key. See [Storage](#storage).

Options are `store:` (default Keychain), `session:` (a custom `URLSession`), `timeout:` (15 s by default), `defaultMetadata:` and `autoMetadata:` (on by default).

Automatic metadata includes `appVersion`, `build`, `bundleId`, `platform` (`ios`/`macos`/`maccatalyst`), `os` (`iOS 18.1`), `device` (`iPhone16,1`), `locale` and `timezone`. Your `defaultMetadata` overrides it, and the metadata of each submission overrides both. The API limits are applied for you: at most 20 keys, keys up to 50 characters and values up to 500.

## SwiftUI

### Feedback button

The button opens the feedback sheet. When there is a new reply, it shows an orange badge and opens the "Messages" tab.

```swift
// A pill in the bottom corner. In a TabView, apply it to the content of a tab.
HomeView()
    .agoraFeedbackButton(client: .shared)

// Or place the button yourself.
AgoraFeedbackButton(client: .shared, style: .row)      // in a List
AgoraFeedbackButton(client: .shared, style: .toolbar)  // in a .toolbar
```

To show a name on your replies, pass `teamName: "My team"` to `AgoraFeedbackButton`. The default is "Team". The modifier `.agoraFeedbackButton` has no `teamName`. If you want the pill with a name, use an overlay:

```swift
HomeView()
    .overlay(alignment: .bottomTrailing) {
        AgoraFeedbackButton(client: .shared, teamName: "My team").padding(16)
    }
```

The styles are `.pill`, `.icon`, `.row` and `.toolbar`. The `.pill` and `.icon` styles use the `.tint` of the environment as their fill. The label is white, or `#111111` if white does not have a 4.5:1 contrast. The system blue gets the dark label. The badge color is fixed: `Color.agoraSignal`.

The button checks for replies when it appears and when the app becomes active, at most one time each 5 minutes.

### Feedback sheet

The button presents `AgoraFeedbackSheet`. To present it yourself, give it a model:

```swift
@StateObject private var feedback = AgoraThreadsModel(client: .shared)
@State private var showFeedback = false

// In the body:
Button("Send Feedback") { showFeedback = true }
    .sheet(isPresented: $showFeedback) {
        AgoraFeedbackSheet(model: feedback, initialTab: .new, teamName: "My team")
    }
```

The sheet has the tabs "New" and "Messages". The tabs show only when the device has a thread. On iOS it uses the medium and large detents. On macOS it is 440 by 520 pt.

### macOS: Help menu

Use `.toolbar` for the window toolbar. For a "Send Feedback…" item in the Help menu, add a command that opens the sheet on the window:

```swift
@main
struct MyApp: App {
    @StateObject private var feedback = AgoraThreadsModel(client: .shared)
    @State private var showsFeedback = false

    var body: some Scene {
        WindowGroup {
            ContentView()
                .sheet(isPresented: $showsFeedback) { AgoraFeedbackSheet(model: feedback) }
        }
        .commands {
            CommandGroup(after: .help) {
                Button("Send Feedback…") { showsFeedback = true }
            }
        }
    }
}
```

### Feedback form

```swift
struct SettingsView: View {
    @State private var showFeedback = false

    var body: some View {
        Button("Send Feedback") { showFeedback = true }
            .sheet(isPresented: $showFeedback) {
                AgoraFeedbackForm(client: .shared, userId: session.userId)
            }
    }
}
```

The form has a kind control with an icon and a label in each segment, a message editor, an optional summary and an optional email. It shows a progress indicator while sending, then a success or error state. The form has its own `NavigationStack`, so present it in a sheet, popover or window rather than pushing it. For a separate window on macOS:

```swift
// In your App:
Window("Send Feedback", id: "feedback") {
    AgoraFeedbackForm(client: .shared, showsCancelButton: false)
}
// Anywhere: @Environment(\.openWindow) var openWindow; openWindow(id: "feedback")
```

Parameters: `kinds`, `initialKind`, `showsTitle`, `showsEmail`, `prefilledEmail`, `userId`, `metadata`, `showsCancelButton` and `onSubmitted`.

### My feedback and replies

```swift
NavigationStack {
    List {
        NavigationLink("My Feedback") { AgoraThreadsView(client: .shared) }
    }
}
```

`AgoraThreadsView` lists the user's submissions with their status and an orange dot for a new reply. Tapping one opens the conversation with a reply field, and opening a thread marks it as seen. You can pull to refresh or swipe to forget a thread on this device.

To show an unread badge elsewhere, own the model yourself:

```swift
@StateObject private var feedback = AgoraThreadsModel(client: .shared)

// In the body:
TabView {
    NavigationStack { AgoraThreadsView(model: feedback) }
        .tabItem { Label("Feedback", systemImage: "bubble.left.and.bubble.right") }
        .badge(feedback.unreadCount)
}
.task { await feedback.refresh() }
```

## Without the UI

```swift
let agora = AgoraClient.shared

// Send. The receipt (id + token) is stored in the Keychain.
let receipt = try await agora.submit(.init(
    kind: .bug,
    message: "The timer resets when I lock the phone",
    email: "ana@example.com",
    metadata: ["screen": "timer"]
))

// On launch or when the feedback screen opens:
let unread = try await agora.unreadReplyCount()

let threads = try await agora.myThreads()        // [AgoraThreadSummary], newest first
let thread = try await agora.thread(id: receipt.id)
try await agora.markSeen(id: thread.id, thread: thread)
try await agora.reply(id: thread.id, body: "Still happening on 1.4.3")

try await agora.forget(id: thread.id)           // or forgetAll() on sign-out
```

| Method | |
|---|---|
| `submit(_:) -> AgoraReceipt` | Sends feedback and stores the receipt |
| `thread(id:token:) -> AgoraThread` | Uses the stored token unless you pass `token` |
| `reply(id:body:token:) -> AgoraMessage` | Posts a follow-up from the user |
| `myThreads() -> [AgoraThreadSummary]` | Fetches all stored threads in parallel with `unreadCount`. Threads deleted on the server are removed from the store. Throws only if every fetch failed. |
| `unreadReplyCount() -> Int` | Total unseen team replies |
| `markSeen(id:thread:)` | Stores the newest team message time (server clock) as seen |
| `receipts()`, `forget(id:)`, `forgetAll()` | Local receipt management |

Models: `AgoraKind`, `AgoraStatus`, `AgoraThread`, `AgoraMessage` (whose `author` is `.team` or `.user`), `AgoraReceipt` and `AgoraThreadSummary` (which exposes the thread's properties through dynamic member lookup). The API's millisecond timestamps are decoded to `Date`.

## Errors

Every call throws `AgoraError`. Each case has a `code` (the API's string code), an `isRetryable` flag and a user-presentable `errorDescription`.

| Case | When |
|---|---|
| `.badRequest(String)` | Invalid field. The string says which one. |
| `.invalidKey`, `.invalidToken` | Wrong or rotated API key, or a wrong thread token |
| `.originNotAllowed`, `.projectArchived` | The project refuses the request |
| `.notFound`, `.methodNotAllowed`, `.payloadTooLarge` | |
| `.rateLimited` | Too many requests. Try again later. |
| `.noToken(id:)` | No stored token for that thread |
| `.network(URLError.Code)`, `.timeout`, `.cancelled` | Transport problems |
| `.invalidResponse`, `.http(status:code:message:)` | Unexpected answers, such as gateway errors |
| `.storage(String)` | Keychain failure |

## Storage

`AgoraReceiptStore` keeps the receipts:

- `.default` is the Keychain. It uses a `kSecClassGenericPassword` item with service `agora.feedback.<first 12 chars of the API key>` and account `receipts`, accessible after first unlock on this device only, and not synced. On macOS it uses the data-protection keychain and falls back to the legacy keychain for unsigned tools.
- `.keychain(namespace:accessGroup:)` lets you pick a fixed namespace. **Use this if you plan to rotate the API key.** Otherwise the default namespace changes with the key, and users lose access to their old threads. Pass `accessGroup` to share threads with an app extension.
- `.inMemory()` is for tests and SwiftUI previews.
- `AgoraReceiptStore(load:save:)` lets you bring your own storage.

## Notes

- Credentials travel as query parameters (`?key=` / `?token=`), the same as in the JS SDK.
- The API key is publishable. It only lets someone create feedback. Don't put secrets in metadata.
- **Limits:** a project accepts 5 submissions per minute and 50 per day, across all of its users. A thread accepts 20 follow-ups per hour, and a project 60 per hour. Requests over these limits throw `.rateLimited`. A user can send 10 follow-ups in a row with no reply from the team, and a thread holds 200 messages or 1 MB of text. Then a follow-up throws `.badRequest`, and its text says what the user must do. See [all limits](https://github.com/yhabib/agora/blob/main/docs/API.md#limits).

## Development

```sh
cd sdk/swift
swift build
swift test   # XCTest with a URLProtocol stub. The core also runs on Linux.
```

## License

[Apache-2.0](https://github.com/yhabib/agora/blob/main/LICENSE)
