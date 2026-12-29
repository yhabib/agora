#if canImport(SwiftUI)
import SwiftUI

/// A ready-made feedback form. Present it in a sheet (iOS), a window or a popover (macOS).
/// It has its own `NavigationStack`, so present it rather than pushing it.
///
/// ```swift
/// .sheet(isPresented: $showFeedback) {
///     AgoraFeedbackForm(client: agora)
/// }
/// ```
public struct AgoraFeedbackForm: View {
    fileprivate let client: AgoraClient
    fileprivate let kinds: [AgoraKind]
    fileprivate let showsTitle: Bool
    fileprivate let showsEmail: Bool
    fileprivate let showsCancelButton: Bool
    fileprivate let userId: String?
    fileprivate let metadata: [String: String]
    fileprivate let onSubmitted: ((AgoraReceipt) -> Void)?
    fileprivate let initialDraft: AgoraDraft

    @State private var draft: AgoraDraft

    /// - Parameters:
    ///   - client: The shared `AgoraClient`.
    ///   - kinds: Kinds the user can choose from, in order.
    ///   - initialKind: Preselected kind (e.g. `.bug` from a "Report a problem" menu item).
    ///   - showsTitle: Show the optional summary field.
    ///   - showsEmail: Show the optional email field.
    ///   - prefilledEmail: Prefill the email when you know it.
    ///   - userId: Your own user reference, attached to the submission.
    ///   - metadata: Extra key/values for this submission (≤ 20 keys in total).
    ///   - showsCancelButton: Hide when the form isn't dismissible (e.g. embedded in a tab).
    ///   - onSubmitted: Called after a successful submission.
    public init(
        client: AgoraClient,
        kinds: [AgoraKind] = AgoraKind.allCases,
        initialKind: AgoraKind? = nil,
        showsTitle: Bool = true,
        showsEmail: Bool = true,
        prefilledEmail: String? = nil,
        userId: String? = nil,
        metadata: [String: String] = [:],
        showsCancelButton: Bool = true,
        onSubmitted: ((AgoraReceipt) -> Void)? = nil
    ) {
        let available = kinds.isEmpty ? AgoraKind.allCases : kinds
        self.client = client
        self.kinds = available
        self.showsTitle = showsTitle
        self.showsEmail = showsEmail
        self.showsCancelButton = showsCancelButton
        self.userId = userId
        self.metadata = metadata
        self.onSubmitted = onSubmitted
        let start = initialKind.flatMap { available.contains($0) ? $0 : nil } ?? available[0]
        self.initialDraft = AgoraDraft(kind: start, email: prefilledEmail ?? "")
        _draft = State(initialValue: initialDraft)
    }

    public var body: some View {
        NavigationStack {
            AgoraFormContent(config: self, draft: $draft)
                .navigationTitle("Send Feedback")
                #if os(iOS)
                .navigationBarTitleDisplayMode(.inline)
                #endif
        }
        #if os(macOS)
        .frame(minWidth: 380, idealWidth: 440, minHeight: 440, idealHeight: 520)
        #endif
    }

    /// A new, empty draft with the same start values.
    var emptyDraft: AgoraDraft { initialDraft }
}

/// The text that the user writes. The owner of the draft keeps it while the form is not on screen.
struct AgoraDraft {
    var kind: AgoraKind
    var title = ""
    var message = ""
    var email: String
    var showsEmailField = false
    var isSending = false
    var errorMessage: String?
    var receipt: AgoraReceipt?

    var trimmedMessage: String {
        message.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var canSend: Bool {
        !trimmedMessage.isEmpty && trimmedMessage.count <= 5000 && !isSending
    }
}

/// The fields, the toolbar and the sent state. It needs a `NavigationStack` around it.
struct AgoraFormContent: View {
    let config: AgoraFeedbackForm
    @Binding var draft: AgoraDraft
    /// `true` in `AgoraFeedbackSheet`, which has less chrome than the form on its own.
    var isCompact = false
    var onViewMessage: ((AgoraReceipt) -> Void)?

    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var bounces = 0
    /// Grows with the text size, so that the placeholder is not cut.
    @ScaledMetric private var compactEditorHeight: CGFloat = 92
    @FocusState private var focusedField: Field?

    private enum Field: Hashable { case title, message, email }

    private var showsEmailField: Bool {
        config.showsEmail && (!isCompact || draft.showsEmailField || !draft.email.isEmpty)
    }

    var body: some View {
        Group {
            if draft.receipt != nil {
                success
                    .transition(.opacity)
            } else {
                form
            }
        }
        .toolbar { toolbar }
    }

    // MARK: - Form

    private var form: some View {
        Form {
            Section {
                AgoraKindControl(kinds: config.kinds, selection: $draft.kind)
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
            } header: {
                if !isCompact { Text("What's it about?") }
            }

            if config.showsTitle {
                Section {
                    TextField("Short summary (optional)", text: $draft.title)
                        .focused($focusedField, equals: .title)
                        .submitLabel(.next)
                        .onSubmit { focusedField = .message }
                }
            }

            Section {
                TextEditor(text: $draft.message)
                    .focused($focusedField, equals: .message)
                    .frame(minHeight: isCompact ? compactEditorHeight : 140)
                    .overlay(alignment: .topLeading) {
                        if draft.message.isEmpty {
                            Text(placeholder)
                                .foregroundStyle(.tertiary)
                                #if os(iOS)
                                .padding(.top, 8)
                                .padding(.leading, 5)
                                #else
                                .padding(.leading, 5)
                                #endif
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
                        }
                    }
                    .accessibilityLabel(Text("Message"))
            } header: {
                if !isCompact { Text("Message") }
            } footer: {
                if draft.trimmedMessage.count > 4500 {
                    Text("\(draft.trimmedMessage.count) / 5000")
                        .foregroundStyle(draft.trimmedMessage.count > 5000 ? Color.red : Color.secondary)
                }
            }

            if config.showsEmail {
                Section {
                    if showsEmailField {
                        emailField
                    } else {
                        Button("Add an email address") {
                            draft.showsEmailField = true
                            focusedField = .email
                        }
                    }
                } footer: {
                    if isCompact {
                        if config.client.autoMetadata { Text("Sends your app version and device model.") }
                    } else {
                        Text("Only if you'd like a reply by email too. Replies always show up in the app.")
                    }
                }
            }

            if let errorMessage = draft.errorMessage {
                Section {
                    Label(errorMessage, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.red)
                        .accessibilityAddTraits(.isStaticText)
                }
            }
        }
        .formStyle(.grouped)
        .agoraSectionSpacing(isCompact ? 12 : nil)
        .disabled(draft.isSending)
        .scrollDismissesKeyboard(.interactively)
    }

    private var emailField: some View {
        TextField("Email (optional)", text: $draft.email)
            .focused($focusedField, equals: .email)
            .autocorrectionDisabled()
            #if os(iOS)
            .textContentType(.emailAddress)
            .keyboardType(.emailAddress)
            .textInputAutocapitalization(.never)
            #endif
            .submitLabel(.send)
            .onSubmit { if draft.canSend { Task { await send() } } }
    }

    private var placeholder: String {
        switch draft.kind {
        case .bug: return "What happened? What did you expect?"
        case .feature: return "What would you like to see?"
        case .question: return "What would you like to know?"
        case .general: return "Tell us anything…"
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        if config.showsCancelButton && draft.receipt == nil {
            ToolbarItem(placement: .cancellationAction) {
                Button("Cancel") { dismiss() }
                    .disabled(draft.isSending)
            }
        }
        ToolbarItem(placement: .confirmationAction) {
            if draft.receipt != nil {
                if config.showsCancelButton {
                    Button("Done") { dismiss() }
                }
            } else if draft.isSending {
                ProgressView()
                    .controlSize(.small)
                    .accessibilityLabel(Text("Sending"))
            } else {
                Button("Send") { Task { await send() } }
                    .disabled(!draft.canSend)
                    .keyboardShortcut(.return, modifiers: .command)
            }
        }
    }

    // MARK: - Success

    private var success: some View {
        ScrollView {
            VStack(spacing: 12) {
                checkMark
                Text("Sent. Thank you.")
                    .font(.title3.weight(.semibold))
                    .multilineTextAlignment(.center)
                // The form on its own cannot know that the app has a feedback button.
                Text(isCompact ? "We reply here. A dot on the Feedback button tells you."
                     : "We reply here. You see it in the app.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { sentActions }
                    VStack(spacing: 12) { sentActions }
                }
                .controlSize(.large)
                .padding(.top, 8)
            }
            .padding(32)
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .contain)
        }
    }

    @ViewBuilder
    private var sentActions: some View {
        Button("Send another") { reset() }
            .buttonStyle(.bordered)
        if let onViewMessage, let receipt = draft.receipt {
            Button("View message") { onViewMessage(receipt) }
                .buttonStyle(.bordered)
        }
    }

    @ViewBuilder
    private var checkMark: some View {
        let mark = Image(systemName: "checkmark.circle.fill")
            .font(.system(size: 48))
            .foregroundStyle(.primary)
            .accessibilityHidden(true)
        if #available(iOS 17, macOS 14, *), !reduceMotion {
            mark
                .symbolEffect(.bounce, value: bounces)
                .onAppear { bounces = 1 }
        } else {
            mark
        }
    }

    // MARK: - Actions

    @MainActor
    private func send() async {
        let mail = draft.email.trimmingCharacters(in: .whitespacesAndNewlines)
        if config.showsEmail, !mail.isEmpty, !mail.contains("@") {
            draft.errorMessage = "That email address doesn't look right."
            focusedField = .email
            return
        }
        guard draft.canSend else { return }
        draft.isSending = true
        draft.errorMessage = nil
        defer { draft.isSending = false }
        do {
            let result = try await config.client.submit(AgoraSubmission(
                kind: draft.kind,
                message: draft.trimmedMessage,
                title: config.showsTitle ? draft.title : nil,
                email: config.showsEmail ? mail : nil,
                userId: config.userId,
                metadata: config.metadata
            ))
            focusedField = nil
            withAnimation { draft.receipt = result }
            config.onSubmitted?(result)
        } catch {
            draft.errorMessage = agoraErrorText(error)
        }
    }

    @MainActor
    private func reset() {
        withAnimation { draft = config.emptyDraft }
        focusedField = .message
    }
}
#endif
