// swift-tools-version:5.9
// Swift Package Manager only reads the manifest at the root of a git repository,
// so this file exposes the Swift SDK that lives in sdk/swift:
//
//     .package(url: "https://github.com/yhabib/agora", from: "0.1.0")
//     .product(name: "AgoraFeedback", package: "agora")
//
// See sdk/swift/README.md. sdk/swift/Package.swift is the same package for local development.
import PackageDescription

let package = Package(
    name: "AgoraFeedback",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [
        .library(name: "AgoraFeedback", targets: ["AgoraFeedback"]),
    ],
    targets: [
        .target(name: "AgoraFeedback", path: "sdk/swift/Sources/AgoraFeedback"),
        .testTarget(
            name: "AgoraFeedbackTests",
            dependencies: ["AgoraFeedback"],
            path: "sdk/swift/Tests/AgoraFeedbackTests"
        ),
    ]
)
