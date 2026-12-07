// swift-tools-version: 5.9
import PackageDescription

// DO NOT MODIFY THIS FILE - managed by Capacitor CLI commands
let package = Package(
    name: "CapApp-SPM",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "CapApp-SPM",
            targets: ["CapApp-SPM"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", exact: "8.5.0"),
        .package(name: "CapacitorApp", path: "../../../node_modules/@capacitor/app"),
        .package(name: "CapacitorFilesystem", path: "../../../node_modules/@capacitor/filesystem"),
        .package(name: "CapacitorHaptics", path: "../../../node_modules/@capacitor/haptics"),
        .package(name: "CapacitorKeyboard", path: "../../../node_modules/@capacitor/keyboard"),
        .package(name: "CapacitorPushNotifications", path: "../../../node_modules/@capacitor/push-notifications"),
        .package(name: "CapacitorShare", path: "../../../node_modules/@capacitor/share"),
        .package(name: "CapawesomeCapacitorAppUpdate", path: "../../../node_modules/@capawesome/capacitor-app-update"),
        .package(name: "RevenuecatPurchasesCapacitor", path: "../../../node_modules/@revenuecat/purchases-capacitor"),
        .package(name: "UsAppIcon", path: "../../../native-plugins/us-app-icon"),
        .package(name: "UsAppLock", path: "../../../native-plugins/us-app-lock"),
        .package(name: "UsAppleSignin", path: "../../../native-plugins/us-apple-signin"),
        .package(name: "UsGoogleSignin", path: "../../../native-plugins/us-google-signin"),
        .package(name: "UsPhoneCalendar", path: "../../../native-plugins/us-phone-calendar"),
        .package(name: "UsPushSupport", path: "../../../native-plugins/us-push-support"),
        .package(name: "UsWidgetBridge", path: "../../../native-plugins/us-widget-bridge")
    ],
    targets: [
        .target(
            name: "CapApp-SPM",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "CapacitorApp", package: "CapacitorApp"),
                .product(name: "CapacitorFilesystem", package: "CapacitorFilesystem"),
                .product(name: "CapacitorHaptics", package: "CapacitorHaptics"),
                .product(name: "CapacitorKeyboard", package: "CapacitorKeyboard"),
                .product(name: "CapacitorPushNotifications", package: "CapacitorPushNotifications"),
                .product(name: "CapacitorShare", package: "CapacitorShare"),
                .product(name: "CapawesomeCapacitorAppUpdate", package: "CapawesomeCapacitorAppUpdate"),
                .product(name: "RevenuecatPurchasesCapacitor", package: "RevenuecatPurchasesCapacitor"),
                .product(name: "UsAppIcon", package: "UsAppIcon"),
                .product(name: "UsAppLock", package: "UsAppLock"),
                .product(name: "UsAppleSignin", package: "UsAppleSignin"),
                .product(name: "UsGoogleSignin", package: "UsGoogleSignin"),
                .product(name: "UsPhoneCalendar", package: "UsPhoneCalendar"),
                .product(name: "UsPushSupport", package: "UsPushSupport"),
                .product(name: "UsWidgetBridge", package: "UsWidgetBridge")
            ]
        )
    ]
)
