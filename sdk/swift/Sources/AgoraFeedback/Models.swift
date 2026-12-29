import Foundation

/// What the user is reporting.
public enum AgoraKind: String, Codable, Sendable, CaseIterable, Identifiable, Hashable {
    case bug, feature, question, general

    public var id: String { rawValue }

    /// A short, user-facing name.
    public var displayName: String {
        switch self {
        case .bug: return "Bug"
        case .feature: return "Idea"
        case .question: return "Question"
        case .general: return "Other"
        }
    }

    /// SF Symbol name for the kind.
    public var systemImage: String {
        switch self {
        case .bug: return "ladybug"
        case .feature: return "lightbulb"
        case .question: return "questionmark.circle"
        case .general: return "bubble.left"
        }
    }
}

/// Where the team has put the feedback.
public enum AgoraStatus: String, Codable, Sendable, CaseIterable, Hashable {
    case new, planned, inProgress, done, declined

    public var displayName: String {
        switch self {
        case .new: return "New"
        case .planned: return "Planned"
        case .inProgress: return "In progress"
        case .done: return "Done"
        case .declined: return "Declined"
        }
    }
}

/// Feedback to send. Only `kind` and `message` are required.
public struct AgoraSubmission: Sendable, Hashable {
    public var kind: AgoraKind
    /// 1–5000 characters after trimming.
    public var message: String
    /// ≤ 200 characters.
    public var title: String?
    /// ≤ 100 characters.
    public var name: String?
    /// ≤ 254 characters, must contain "@".
    public var email: String?
    /// Your app's own user reference, ≤ 200 characters.
    public var userId: String?
    /// Merged over the automatic device metadata and the client's `defaultMetadata`.
    public var metadata: [String: String]

    public init(
        kind: AgoraKind,
        message: String,
        title: String? = nil,
        name: String? = nil,
        email: String? = nil,
        userId: String? = nil,
        metadata: [String: String] = [:]
    ) {
        self.kind = kind
        self.message = message
        self.title = title
        self.name = name
        self.email = email
        self.userId = userId
        self.metadata = metadata
    }
}

/// What the client keeps on the device for each submission (in the Keychain by default).
public struct AgoraReceipt: Codable, Sendable, Hashable, Identifiable {
    public let id: Int
    /// Thread token (`agt_…`). The server never returns it again.
    public let token: String
    public let kind: AgoraKind
    /// Title as submitted, or the first line of the message.
    public let title: String
    public let createdAt: Date
    /// Server time of the newest team message the user has seen.
    public var lastSeenAt: Date?

    public init(id: Int, token: String, kind: AgoraKind, title: String, createdAt: Date, lastSeenAt: Date? = nil) {
        self.id = id
        self.token = token
        self.kind = kind
        self.title = title
        self.createdAt = createdAt
        self.lastSeenAt = lastSeenAt
    }
}

/// One message in a thread.
public struct AgoraMessage: Codable, Sendable, Hashable, Identifiable {
    public enum Author: String, Codable, Sendable, Hashable {
        /// The developer's reply.
        case team
        /// The submitter's follow-up.
        case user
    }

    public let id: Int
    public let author: Author
    public let body: String
    public let createdAt: Date

    public init(id: Int, author: Author, body: String, createdAt: Date) {
        self.id = id
        self.author = author
        self.body = body
        self.createdAt = createdAt
    }
}

/// A submission and its public conversation.
public struct AgoraThread: Codable, Sendable, Hashable, Identifiable {
    public let id: Int
    public let projectId: String
    public let kind: AgoraKind
    public let status: AgoraStatus
    public let title: String
    public let message: String
    public let createdAt: Date
    public let updatedAt: Date
    public var messages: [AgoraMessage]

    public init(
        id: Int,
        projectId: String,
        kind: AgoraKind,
        status: AgoraStatus,
        title: String,
        message: String,
        createdAt: Date,
        updatedAt: Date,
        messages: [AgoraMessage]
    ) {
        self.id = id
        self.projectId = projectId
        self.kind = kind
        self.status = status
        self.title = title
        self.message = message
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.messages = messages
    }

    /// Server time of the newest team message, if any.
    public var latestTeamMessageAt: Date? {
        messages.filter { $0.author == .team }.map(\.createdAt).max()
    }

    /// Team messages newer than `lastSeen`.
    public func unreadCount(since lastSeen: Date?) -> Int {
        messages.filter { message in
            guard message.author == .team else { return false }
            guard let lastSeen else { return true }
            return message.createdAt > lastSeen
        }.count
    }
}

/// A thread from `myThreads()`, with its unread team-reply count.
@dynamicMemberLookup
public struct AgoraThreadSummary: Sendable, Hashable, Identifiable {
    public var thread: AgoraThread
    public var unreadCount: Int

    public init(thread: AgoraThread, unreadCount: Int) {
        self.thread = thread
        self.unreadCount = unreadCount
    }

    public var id: Int { thread.id }
    public var hasUnread: Bool { unreadCount > 0 }

    public subscript<T>(dynamicMember keyPath: KeyPath<AgoraThread, T>) -> T {
        thread[keyPath: keyPath]
    }
}

// MARK: - Wire formats

struct SubmitRequest: Encodable {
    let kind: AgoraKind
    let message: String
    let title: String?
    let name: String?
    let email: String?
    let userId: String?
    let metadata: [String: String]?
}

struct SubmitResponse: Decodable {
    let id: Int
    let token: String
    let status: AgoraStatus?
    let createdAt: Date?
}

struct ReplyRequest: Encodable {
    let body: String
}

struct ReplyResponse: Decodable {
    let message: AgoraMessage
}

struct ErrorEnvelope: Decodable {
    struct Body: Decodable {
        let code: String
        let message: String?
    }

    let error: Body
}

enum AgoraCoding {
    static func decoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .millisecondsSince1970
        return d
    }

    static func encoder() -> JSONEncoder {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .millisecondsSince1970
        e.outputFormatting = [.sortedKeys]
        return e
    }
}
