// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "AIPiekselDeepSeekHarnessPro",
    platforms: [
        .macOS(.v14)
    ],
    products: [
        .executable(
            name: "AIPiekselDeepSeekHarnessPro",
            targets: ["AIPiekselDeepSeekHarnessPro"]
        )
    ],
    targets: [
        .executableTarget(
            name: "AIPiekselDeepSeekHarnessPro",
            path: "Sources"
        )
    ]
)
