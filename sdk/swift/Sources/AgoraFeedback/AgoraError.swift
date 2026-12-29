import Foundation

/// Everything that can go wrong talking to Agora.
public enum AgoraError: Error, Sendable, Equatable {
    // Returned by the API (see docs/API.md).
    /// The JSON is malformed or a field is invalid. The associated value says which.
    case badRequest(String)
    /// The API key is missing, unknown, or rotated.
    case invalidKey
    /// The thread token is missing or wrong.
    case invalidToken
    /// The request's `Origin` is not in the project allowlist (web only).
    case originNotAllowed
    /// The project no longer accepts feedback.
    case projectArchived
    /// Unknown route or feedback id (e.g. the thread was deleted).
    case notFound
    case methodNotAllowed
    case payloadTooLarge
    /// Too many requests. Retry later.
    case rateLimited

    // Raised by the client.
    /// No stored token for this thread and none was passed.
    case noToken(id: Int)
    /// Offline, DNS, TLS…
    case network(URLError.Code)
    /// The request took longer than the client's timeout.
    case timeout
    /// The task was cancelled.
    case cancelled
    /// The server answered with something that isn't the documented JSON.
    case invalidResponse
    /// A non-2xx answer with an unknown or missing error code.
    case http(status: Int, code: String?, message: String?)
    /// Reading or writing the receipt store failed (e.g. Keychain status).
    case storage(String)

    /// The API error code or a client-side code, e.g. `"rate_limited"`, `"timeout"`.
    public var code: String {
        switch self {
        case .badRequest: return "bad_request"
        case .invalidKey: return "invalid_key"
        case .invalidToken: return "invalid_token"
        case .originNotAllowed: return "origin_not_allowed"
        case .projectArchived: return "project_archived"
        case .notFound: return "not_found"
        case .methodNotAllowed: return "method_not_allowed"
        case .payloadTooLarge: return "payload_too_large"
        case .rateLimited: return "rate_limited"
        case .noToken: return "no_token"
        case .network: return "network_error"
        case .timeout: return "timeout"
        case .cancelled: return "cancelled"
        case .invalidResponse: return "invalid_response"
        case let .http(_, code, _): return code ?? "http_error"
        case .storage: return "storage_error"
        }
    }

    /// True for errors worth retrying later.
    public var isRetryable: Bool {
        switch self {
        case .network, .timeout, .rateLimited: return true
        case let .http(status, _, _): return status >= 500
        default: return false
        }
    }

    /// Maps an HTTP error response to an `AgoraError`.
    static func from(status: Int, body: Data) -> AgoraError {
        let envelope = try? JSONDecoder().decode(ErrorEnvelope.self, from: body)
        let message = envelope?.error.message
        switch envelope?.error.code {
        case "bad_request"?: return .badRequest(message ?? "Bad request")
        case "invalid_key"?: return .invalidKey
        case "invalid_token"?: return .invalidToken
        case "origin_not_allowed"?: return .originNotAllowed
        case "project_archived"?: return .projectArchived
        case "not_found"?: return .notFound
        case "method_not_allowed"?: return .methodNotAllowed
        case "payload_too_large"?: return .payloadTooLarge
        case "rate_limited"?: return .rateLimited
        case let other?: return .http(status: status, code: other, message: message)
        case nil:
            // No envelope (e.g. a gateway error page): fall back to the status.
            switch status {
            case 404: return .notFound
            case 405: return .methodNotAllowed
            case 413: return .payloadTooLarge
            case 429: return .rateLimited
            default: return .http(status: status, code: nil, message: nil)
            }
        }
    }

    static func from(urlError: URLError) -> AgoraError {
        switch urlError.code {
        case .timedOut: return .timeout
        case .cancelled: return .cancelled
        default: return .network(urlError.code)
        }
    }
}

extension AgoraError: LocalizedError {
    public var errorDescription: String? {
        switch self {
        case let .badRequest(message): return message
        case .invalidKey: return "This app's feedback key is not valid."
        case .invalidToken: return "This conversation is no longer available."
        case .originNotAllowed: return "Feedback isn't accepted from this site."
        case .projectArchived: return "Feedback is closed for this app."
        case .notFound: return "This conversation no longer exists."
        case .methodNotAllowed, .invalidResponse: return "The feedback service answered unexpectedly."
        case .payloadTooLarge: return "The message is too long."
        case .rateLimited: return "Too many messages right now. Please try again in a minute."
        case .noToken: return "This conversation isn't stored on this device."
        case .network: return "You seem to be offline. Please try again."
        case .timeout: return "The feedback service took too long to answer. Please try again."
        case .cancelled: return "The request was cancelled."
        case let .http(status, _, message): return message ?? "The feedback service returned an error (\(status))."
        case let .storage(message): return "Couldn't access secure storage: \(message)"
        }
    }
}
