// swift-tools-version:5.9
// Local development manifest (`cd sdk/swift && swift test`).
// Apps that depend on Agora through the git URL use the root-level Package.swift,
// which points at the same sources.
import PackageDescription

let package = Package(
    name: "AgoraFeedback",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [
        .library(name: "AgoraFeedback", targets: ["AgoraFeedback"]),
    ],
    targets: [
        .target(name: "AgoraFeedback"),
        .testTarget(name: "AgoraFeedbackTests", dependencies: ["AgoraFeedback"]),
    ]
)
