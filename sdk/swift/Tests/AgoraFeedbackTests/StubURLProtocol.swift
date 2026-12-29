import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// A captured request: method, URL, headers and body.
struct CapturedRequest: Sendable {
    let method: String
    let url: URL
    let headers: [String: String]
    let body: Data?

    func header(_ name: String) -> String? {
        headers.first { $0.key.caseInsensitiveCompare(name) == .orderedSame }?.value
    }

    func json() throws -> [String: Any] {
        try JSONSerialization.jsonObject(with: body ?? Data()) as? [String: Any] ?? [:]
    }
}

enum StubResponse: Sendable {
    case json(Int, String)
    case raw(Int, String)
    case failure(URLError.Code)
}

/// Routes every request of a session to a per-test handler.
final class StubURLProtocol: URLProtocol {
    typealias Handler = @Sendable (CapturedRequest) -> StubResponse

    private static let lock = NSLock()
    private static var _handler: Handler?
    private static var _requests: [CapturedRequest] = []

    static var handler: Handler? {
        get { lock.lock(); defer { lock.unlock() }; return _handler }
        set { lock.lock(); defer { lock.unlock() }; _handler = newValue; _requests = [] }
    }

    static var requests: [CapturedRequest] {
        lock.lock(); defer { lock.unlock() }; return _requests
    }

    static func session() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubURLProtocol.self]
        return URLSession(configuration: config)
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        let captured = CapturedRequest(
            method: request.httpMethod ?? "GET",
            url: request.url!,
            headers: request.allHTTPHeaderFields ?? [:],
            body: request.httpBody ?? Self.read(request.httpBodyStream)
        )
        Self.lock.lock()
        Self._requests.append(captured)
        let handler = Self._handler
        Self.lock.unlock()

        switch handler?(captured) ?? .raw(500, "no handler") {
        case let .failure(code):
            client?.urlProtocol(self, didFailWithError: URLError(code))
        case let .json(status, body), let .raw(status, body):
            let response = HTTPURLResponse(
                url: request.url!, statusCode: status, httpVersion: "HTTP/1.1",
                headerFields: ["Content-Type": "application/json"]
            )!
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Data(body.utf8))
            client?.urlProtocolDidFinishLoading(self)
        }
    }

    override func stopLoading() {}

    private static func read(_ stream: InputStream?) -> Data? {
        guard let stream else { return nil }
        stream.open()
        defer { stream.close() }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 4096)
        while stream.hasBytesAvailable {
            let n = stream.read(&buffer, maxLength: buffer.count)
            if n <= 0 { break }
            data.append(buffer, count: n)
        }
        return data
    }
}
