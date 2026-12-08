// swift-tools-version: 5.9
import PackageDescription

// Local Capacitor plugin (Noi, calendario del telefono, 07/12/2026). The
// package and product name must be "UsPhoneCalendar": Capacitor CLI derives
// it from "@us/phone-calendar".
let package = Package(
    name: "UsPhoneCalendar",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "UsPhoneCalendar",
            targets: ["UsPhoneCalendarPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "UsPhoneCalendarPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/UsPhoneCalendarPlugin")
    ]
)
