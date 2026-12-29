#if canImport(SwiftUI)
import SwiftUI

/// The tabs of `AgoraFeedbackSheet`.
public enum AgoraFeedbackTab: Sendable {
    case new, messages
}

/// The sheet content: tabs "New" and "Messages". The tabs show only when the device has a thread.
/// It has its own `NavigationStack`, so present it in a sheet.
///
/// ```swift
/// .sheet(isPresented: $showFeedback) {
///     AgoraFeedbackSheet(model: feedback, teamName: "Gym Tracker team")
/// }
/// ```
public struct AgoraFeedbackSheet: View {
    @StateObject private var model: AgoraThreadsModel
    private let teamName: String?
    @State private var tab: AgoraFeedbackTab
    @State private var draft: AgoraDraft
    @State private var hasReceipts = false
    @State private var sentThread: AgoraThread?
    @State private var showsSentThread = false
    #if os(iOS)
    @State private var detent: PresentationDetent
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    #endif
    @Environment(\.dismiss) private var dismiss

    public init(model: AgoraThreadsModel, initialTab: AgoraFeedbackTab = .new, teamName: String? = nil) {
        _model = StateObject(wrappedValue: model)
        self.teamName = teamName
        _tab = State(initialValue: initialTab)
        _draft = State(initialValue: AgoraFeedbackForm(client: model.client).emptyDraft)
        #if os(iOS)
        _detent = State(initialValue: initialTab == .messages ? .large : .medium)
        #endif
    }

    private var form: AgoraFeedbackForm {
        AgoraFeedbackForm(client: model.client, showsTitle: false) { _ in
            hasReceipts = true
            Task { await model.refresh() }
        }
    }

    private var showsTabs: Bool {
        (hasReceipts || !model.threads.isEmpty) && draft.receipt == nil
    }

    public var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if showsTabs { tabs }
                content
            }
            .background(Color.agoraGrouped.ignoresSafeArea())
            .navigationTitle("Feedback")
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .navigationDestination(isPresented: $showsSentThread) {
                if let sentThread {
                    AgoraThreadDetailView(client: model.client, thread: sentThread) { thread in
                        await model.didView(thread)
                    }
                    .teamName(teamName)
                }
            }
        }
        .task { hasReceipts = !((try? await model.client.receipts()) ?? []).isEmpty }
        // A swipe must not lose what the user wrote.
        .interactiveDismissDisabled(draft.isSending || (draft.receipt == nil && !draft.trimmedMessage.isEmpty))
        #if os(iOS)
        .presentationDetents([.medium, .large], selection: $detent)
        .presentationDragIndicator(.visible)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            detent = .large
        }
        .onAppear {
            if dynamicTypeSize.isAccessibilitySize { detent = .large }
        }
        #elseif os(macOS)
        .frame(width: 440, height: 520)
        #endif
    }

    private var tabs: some View {
        Picker("Section", selection: $tab) {
            Text("New").tag(AgoraFeedbackTab.new)
            Text("Messages").tag(AgoraFeedbackTab.messages)
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .padding(.horizontal)
        .padding(.top, 8)
        // The sent state shows on the "New" tab, so the user stays there until the request ends.
        .disabled(draft.isSending)
    }

    @ViewBuilder
    private var content: some View {
        switch tab {
        case .new:
            AgoraFormContent(config: form, draft: $draft, isCompact: true) { receipt in
                view(receipt)
            }
        case .messages:
            AgoraThreadsView(model: model, teamName: teamName) { tab = .new }
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }
                    }
                }
        }
    }

    private func view(_ receipt: AgoraReceipt) {
        draft = form.emptyDraft
        tab = .messages
        Task {
            await model.refresh()
            sentThread = model.threads.first { $0.id == receipt.id }?.thread
            showsSentThread = sentThread != nil
        }
    }
}
#endif
