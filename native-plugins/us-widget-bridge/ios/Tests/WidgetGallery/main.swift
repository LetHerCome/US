// The iPhone widget gallery (widget del redesign, 26/11/2026): every widget
// of the extension, every family, by day and by night, drawn by the real
// views with a sample couple (Bea, the app's two starting avatars) and saved as PNG.
// Ti penso B and the ritocco (14/12/2026): the heart's states (idle, their
// thought, counting «×7», sent «×10») and a long name (Massimiliano), to see
// that a name keeps its own line and is never cut to make room for the words.
// Built by ios-native.yml with swiftc for the iOS Simulator together with
// the extension's views and the widget core, run with `simctl spawn`; the
// pictures are the job's artifact. Never real data.
//
// Arguments: <output folder> <extension Resources folder> <sample pictures folder>
import CoreText
import SwiftUI
import UIKit
import WidgetKit

let arguments = CommandLine.arguments
let output = URL(fileURLWithPath: arguments.count > 1 ? arguments[1] : NSTemporaryDirectory())
let resources = URL(fileURLWithPath: arguments.count > 2 ? arguments[2] : ".")
let samples = URL(fileURLWithPath: arguments.count > 3 ? arguments[3] : ".")
try? FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
for font in ["Fraunces.ttf", "Fraunces-Italic.ttf", "Figtree.ttf"] {
    CTFontManagerRegisterFontsForURL(resources.appendingPathComponent(font) as CFURL, .process, nil)
}
func picture(_ name: String) -> UIImage? { UIImage(contentsOfFile: samples.appendingPathComponent(name).path) }
// The app's starting avatars, from the extension's own folder (no App Group here).
UsAvatar.startingFolder = resources.appendingPathComponent("Avatars", isDirectory: true)

let now = Date()
func ago(_ seconds: TimeInterval) -> String { UsWidgetContract.format(now.addingTimeInterval(-seconds)) }
/// The sample couple with a name, and whether their thought is waiting.
func couple(_ name: String, thought: Bool) -> [String: Any] {
    var out = UsSample.snapshot
    var think: [String: Any] = ["partnerName": name, "todayCount": 12, "todayDate": UsWidgetModels.romeToday(now)]
    if thought {
        think["lastReceivedAt"] = ago(300)
        think["lastReceivedTaps"] = 5
    }
    out["think"] = think
    return out
}
let snapshot = couple("Bea", thought: true)
let quiet = couple("Bea", thought: false)
let long = couple("Massimiliano", thought: false)
let images: [String: UIImage] = ["memories": picture("memories.webp"), "memories_wide": picture("memories_wide.webp"),
                                 "lavagna": picture("lavagna.png"), "lavagna_night": picture("lavagna_night.png")].compactMapValues { $0 }
let entry = UsCardEntry(date: now, snapshot: snapshot, images: images)
let longEntry = UsCardEntry(date: now, snapshot: long, images: images)
let counting: [String: Any] = ["status": "counting", "at": ago(0.5), "actionId": "1b4e28ba-2fa1-41d2-883f-0016d3cca427", "taps": 7]
let sent: [String: Any] = ["status": "sent", "at": ago(5), "sentAt": ago(5), "actionId": "1b4e28ba-2fa1-41d2-883f-0016d3cca427", "taps": 10]
/// Ti penso in each of its states: the snapshot and what the widget did last.
let thinks: [String: (snapshot: [String: Any], action: [String: Any]?)] = [
    "think": (quiet, nil), "think_got": (snapshot, nil), "think_conta": (quiet, counting), "think_inviato": (quiet, sent), "think_lungo": (long, nil)
]

struct Size { let name: String; let family: WidgetFamily; let width: CGFloat; let height: CGFloat }
let small = Size(name: "s", family: .systemSmall, width: 170, height: 170)
let medium = Size(name: "m", family: .systemMedium, width: 364, height: 170)
let large = Size(name: "l", family: .systemLarge, width: 364, height: 382)
let circular = Size(name: "circle", family: .accessoryCircular, width: 76, height: 76)
let rectangular = Size(name: "rect", family: .accessoryRectangular, width: 172, height: 76)
let inline = Size(name: "inline", family: .accessoryInline, width: 260, height: 24)

/// "noi_lungo" is the Noi widget: the kind without the variant.
func base(_ kind: String) -> String { kind.split(separator: "_").first.map(String.init) ?? kind }

/// The card the system draws behind a widget (containerBackground does nothing outside a widget).
@ViewBuilder
func card(_ kind: String, _ size: Size, _ scheme: ColorScheme) -> some View {
    switch size.family {
    case .accessoryCircular: Circle().fill(Color.white.opacity(0.16))
    case .accessoryRectangular, .accessoryInline: Color.clear
    default:
        if kind == "photo", let photo = picture("photo.jpg") {
            ZStack {
                Color.clear.overlay(Image(uiImage: photo).resizable().aspectRatio(contentMode: .fill)).clipped()
                UsPalette.velo(scheme)
            }
        } else {
            ZStack {
                kind == "lavagna" ? UsPalette.board(scheme) : UsPalette.surface(scheme)
                // Il filo dei due colori, as the widget's own card draws it.
                if let glow = UsCards.glow(base(kind), size.family, snapshot) { glow }
            }
        }
    }
}

@ViewBuilder
func widget(_ kind: String, _ size: Size) -> some View {
    let shown = kind.hasSuffix("_lungo") ? longEntry : entry
    if let think = thinks[kind] {
        UsThinkWidgetView(entry: UsThinkEntry(date: now, model: UsWidgetModels.think(think.snapshot, action: think.action, hasCredential: true, now: now),
                                              snapshot: think.snapshot), family: size.family)
    } else {
        switch base(kind) {
        case "photo": UsPhotoWidgetView(entry: UsPhotoEntry(date: now, days: 195, photo: picture("photo.jpg"), snapshot: snapshot), family: size.family)
        case "daily": UsDailyView(entry: shown, family: size.family)
        case "status": UsStatusView(entry: shown, family: size.family)
        case "noi": UsNoiView(entry: shown, family: size.family)
        case "message": UsMessageView(entry: shown, family: size.family)
        case "memories": UsMemoriesView(entry: shown, family: size.family)
        case "lavagna": UsLavagnaView(entry: shown, family: size.family)
        default: UsPostitView(entry: shown, family: size.family)
        }
    }
}

let plan: [(String, [Size])] = [
    ("think", [small, medium, circular, inline]), ("think_got", [small, medium, circular, inline]),
    ("think_conta", [small, medium, circular, inline]), ("think_inviato", [small, medium, circular, inline]), ("think_lungo", [small, medium, inline]),
    ("photo", [small, medium, large, circular, inline]), ("daily", [small, medium, rectangular]), ("daily_lungo", [medium, rectangular]),
    ("status", [small, medium, circular, rectangular]), ("status_lungo", [small, medium, rectangular]),
    ("noi", [small, medium, circular, rectangular]), ("noi_lungo", [small, medium, rectangular]),
    ("message", [small, medium, circular, rectangular, inline]), ("message_lungo", [small, medium, rectangular, inline]),
    ("memories", [small, medium]), ("lavagna", [small, medium]), ("lavagna_lungo", [medium]), ("postit", [small, medium])
]

var written = 0
MainActor.assumeIsolated {
    for (kind, sizes) in plan {
        for size in sizes {
            let lock = [.accessoryCircular, .accessoryRectangular, .accessoryInline].contains(size.family)
            for scheme in lock ? [ColorScheme.dark] : [.light, .dark] {
                let padding: CGFloat = lock ? 0 : 16
                let view = ZStack {
                    card(kind, size, scheme)
                    widget(kind, size).padding(padding)
                }
                .frame(width: size.width, height: size.height)
                .clipShape(RoundedRectangle(cornerRadius: lock ? (size.family == .accessoryCircular ? size.width / 2 : 12) : 22, style: .continuous))
                .foregroundStyle(lock ? Color.white : Color.primary)
                .environment(\.colorScheme, scheme)
                .padding(lock ? 10 : 0)
                .background(lock ? Color(white: 0.22) : Color.clear)
                let renderer = ImageRenderer(content: view)
                renderer.scale = 3
                guard let data = renderer.uiImage?.pngData() else { print("not ok - \(kind) \(size.name)"); continue }
                let name = "\(kind)_\(size.name)_\(scheme == .dark ? "notte" : "giorno").png"
                try? data.write(to: output.appendingPathComponent(name))
                written += 1
            }
        }
    }
}
print("widget gallery: \(written) pictures in \(output.path)")
exit(written > 0 ? 0 : 1)
