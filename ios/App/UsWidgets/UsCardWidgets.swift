import SwiftUI
import UIKit
import WidgetKit

// Widget del redesign (founder, 26/11/2026; tavola Hkj3ojVe3bwEHfg9XeJf6A,
// «tutte okay»): the seven widgets iPhone did not have yet, the same as
// Android (Us*WidgetProvider.java), and their lock-screen faces. Each reads
// the snapshot the app writes (UsWidgetStore) and never the network.
//
// Ritocco (founder, 14/12/2026; tavola L2zSBMXUVhYHJ6FEbdPQTh): the same
// structure, with the couple's avatars everywhere (never the old shapes), a
// thread of the two colours over the card instead of a flat one, who of the
// two always in sight, and the names rule: a name keeps a line of its own, is
// never cut to a nickname, and the rest of the sentence goes above or below it.

// MARK: - Entry and provider

struct UsCardEntry: TimelineEntry {
    let date: Date
    let snapshot: [String: Any]?
    /// The pictures US prepared (polaroids, the board's drawing), by slot.
    var images: [String: UIImage] = [:]
}

struct UsCardProvider: TimelineProvider {
    let kind: String

    func placeholder(in context: Context) -> UsCardEntry {
        UsCardEntry(date: Date(), snapshot: UsSample.snapshot)
    }

    func getSnapshot(in context: Context, completion: @escaping (UsCardEntry) -> Void) {
        if context.isPreview { return completion(placeholder(in: context)) }
        completion(entry(now: Date(), family: context.family))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<UsCardEntry>) -> Void) {
        let now = Date()
        let entry = entry(now: now, family: context.family)
        completion(Timeline(entries: [entry], policy: .after(UsCards.nextChange(kind, entry.snapshot, now: now))))
    }

    private func entry(now: Date, family: WidgetFamily) -> UsCardEntry {
        let store = UsWidgetStore.shared()
        let snapshot = store?.readSnapshot()
        var images: [String: UIImage] = [:]
        let slots: [String]
        switch kind {
        case "memories": slots = family == .systemSmall ? ["memories"] : ["memories_wide"]
        case "lavagna": slots = ["lavagna", "lavagna_night"]
        default: slots = []
        }
        for slot in slots {
            if let image = UsArt.downsampled(store?.readPortrait(slot), maxPixels: 700) { images[slot] = image }
        }
        return UsCardEntry(date: now, snapshot: snapshot, images: images)
    }
}

enum UsCards {
    /// The moment a widget of this kind changes by itself (a relative time, the faces at 22 and 6, midnight).
    static func nextChange(_ kind: String, _ snapshot: [String: Any]?, now: Date) -> Date {
        let faces = [UsWidgetModels.face(snapshot, me: true, now: now).next, UsWidgetModels.face(snapshot, me: false, now: now).next]
        switch kind {
        case "status": return usNextChange(faces, now: now)
        case "noi": return usNextChange([UsWidgetModels.couple(snapshot, now: now).nextChange] + faces, now: now)
        case "daily": return usNextChange(faces, now: now)
        case "message": return usNextChange([UsWidgetModels.message(snapshot, now: now).nextChange], now: now)
        case "memories": return usNextChange([UsWidgetModels.memories(snapshot, now: now).nextChange], now: now)
        case "lavagna": return usNextChange([UsWidgetModels.lavagna(snapshot, now: now).nextChange] + faces, now: now)
        default: return usNextChange([], now: now)
        }
    }

    /// Il filo dei due colori of each widget (UsWidgetCharacter.glow on Android): whose light, and from where.
    static func glow(_ kind: String, _ family: WidgetFamily, _ snapshot: [String: Any]?) -> UsGlow? {
        guard family == .systemSmall || family == .systemMedium else { return nil }
        let me = UsWidgetModels.person(snapshot, me: true)
        let them = UsWidgetModels.person(snapshot, me: false)
        let wide = family == .systemMedium
        switch kind {
        case "think", "message": return UsGlow(mine: nil, theirs: them, place: .corners)
        case "daily", "memories", "postit": return UsGlow(mine: me, theirs: them, place: .corners)
        case "noi": return wide ? UsGlow(mine: me, theirs: them, place: .bottom) : UsGlow(mine: nil, theirs: them, place: .corners)
        case "status": return UsGlow(mine: wide ? me : nil, theirs: them, place: .top)
        default: return nil
        }
    }
}

/// The widget's family from the environment; the gallery passes its own.
struct UsFamily<Content: View>: View {
    @Environment(\.widgetFamily) private var family
    let content: (WidgetFamily) -> Content
    var body: some View { content(family) }
}

/// The card under a widget: foglio by day, the warm night in the dark (system
/// families); the system's own soft disc or nothing on the lock screen.
struct UsCard: ViewModifier {
    let family: WidgetFamily
    var board = false
    var glow: UsGlow?
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        content.usWidgetBackground {
            switch family {
            case .accessoryCircular: AccessoryWidgetBackground()
            case .accessoryRectangular, .accessoryInline: Color.clear
            default:
                ZStack {
                    board ? UsPalette.board(scheme) : UsPalette.surface(scheme)
                    if let glow = glow { glow }
                }
            }
        }
    }
}

extension View {
    func usCard(_ family: WidgetFamily, board: Bool = false, glow: UsGlow? = nil) -> some View {
        modifier(UsCard(family: family, board: board, glow: glow))
    }
}

// MARK: - La domanda di oggi

struct UsDailyView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let daily = UsWidgetModels.daily(entry.snapshot, now: entry.date)
        let partner = UsWidgetModels.partnerName(entry.snapshot)
        let who = partner.isEmpty ? UsWidgetText.t("la sua risposta", "their answer") : partner
        let status = UsWidgetModels.dailyStatus(daily.state, who: who, named: !partner.isEmpty)
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let title = UsWidgetText.t("La domanda di oggi", "Question of the day")
        let question = daily.shown ? daily.question
            : daily.state == "stale" ? UsWidgetText.t("Apri US per la domanda nuova", "Open US for the new question")
            : UsWidgetText.t("La domanda di oggi vi aspetta in US", "Today’s question is waiting in US")
        let wave = daily.state == "your_turn" ? "saluta" : ""
        let face = UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face
        Group {
            switch family {
            case .accessoryRectangular:
                // «La domanda di oggi», «Bea ha risposto.», «Tocca a te»: one line each.
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: title).font(.headline).lineLimit(1).minimumScaleFactor(0.8)
                    if !status.plain.isEmpty { Text(verbatim: status.plain).font(.caption).lineLimit(1).minimumScaleFactor(0.75) }
                    Text(verbatim: status.bold).font(.caption.weight(.bold)).lineLimit(status.plain.isEmpty ? 2 : 1).minimumScaleFactor(0.75)
                }
            case .systemMedium:
                VStack(alignment: .leading, spacing: 8) {
                    UsLabel(text: title, me: me)
                    Text(verbatim: question).font(UsFonts.fraunces(19)).foregroundColor(UsPalette.ink(scheme)).lineLimit(3).minimumScaleFactor(0.8)
                    Spacer(minLength: 0)
                    HStack(spacing: 8) {
                        UsCharacterView(person: them, face: face, reaction: wave, size: 32)
                        VStack(alignment: .leading, spacing: 0) {
                            if !status.plain.isEmpty {
                                Text(verbatim: status.plain).font(UsFonts.figtree(12)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.75)
                            }
                            Text(verbatim: status.bold).font(UsFonts.figtree(12, bold: true)).foregroundColor(UsPalette.sub(scheme))
                                .lineLimit(status.plain.isEmpty ? 2 : 1).minimumScaleFactor(0.75)
                        }
                        Spacer(minLength: 4)
                        UsPill(text: UsWidgetModels.dailyButton(daily.state), me: me, them: them)
                    }
                }
            default:
                VStack(alignment: .leading, spacing: 8) {
                    UsLabel(text: title, me: me)
                    Text(verbatim: question).font(UsFonts.fraunces(17)).foregroundColor(UsPalette.ink(scheme)).lineLimit(4).minimumScaleFactor(0.75)
                    Spacer(minLength: 0)
                    HStack { Spacer(); UsPill(text: UsWidgetModels.dailyButton(daily.state), me: me, them: them) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("daily", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL("daily"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title). \(question). \([status.plain, status.bold].filter { !$0.isEmpty }.joined(separator: " "))" as String)
    }
}

struct UsDailyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("daily"), provider: UsCardProvider(kind: "daily")) { entry in
            UsFamily { UsDailyView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("La domanda di oggi", "Question of the day"))
        .description(UsWidgetText.t("La domanda di oggi e a chi tocca rispondere. Mai le risposte.",
                                    "Today’s question and whose turn it is. Never the answers."))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: - Come stai («Voi due»)

struct UsStatusView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let partner = UsWidgetModels.partnerName(entry.snapshot)
        let name = partner.isEmpty ? UsWidgetText.t("La tua persona", "Your person") : partner
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let mine = UsWidgetModels.statusPerson(entry.snapshot, me: true, now: entry.date)
        let theirs = UsWidgetModels.statusPerson(entry.snapshot, me: false, now: entry.date)
        let myFace = UsWidgetModels.face(entry.snapshot, me: true, now: entry.date).face
        let theirFace = UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face
        let theirLine = theirs.shown ? theirs.line : UsWidgetText.t("Nessuno stato", "No status")
        let you = UsWidgetText.t("Tu", "You")
        Group {
            switch family {
            case .accessoryCircular:
                UsCharacterView(person: them, face: theirFace, size: 46, mono: true)
            case .accessoryRectangular:
                // Their avatar in grey, their name on its own line, how they are under it.
                HStack(spacing: 6) {
                    UsCharacterView(person: them, face: theirFace, size: 40, mono: true)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: name).font(.headline).lineLimit(1).minimumScaleFactor(0.75)
                        Text(verbatim: theirLine).font(.caption).lineLimit(2).minimumScaleFactor(0.8)
                    }
                    Spacer(minLength: 0)
                }
            case .systemMedium:
                HStack(spacing: 0) {
                    person(me, face: myFace, name: you, line: mine.shown ? mine.line : UsWidgetText.t("Tocca per dirlo", "Tap to tell"), size: 80)
                    Rectangle().fill(UsPalette.line(scheme)).frame(width: 1).padding(.vertical, -16)
                    person(them, face: theirFace, name: name, line: theirLine, size: 76)
                }
            default:
                person(them, face: theirFace, name: name, line: theirLine, size: 86)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("status", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL("status"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken(you: you, mine: mine, name: name, theirLine: theirLine))
    }

    private func spoken(you: String, mine: UsWidgetModels.StatusPerson, name: String, theirLine: String) -> String {
        let myLine = mine.shown ? mine.line : UsWidgetText.t("nessuno stato", "no status")
        return "\(you): \(myLine). \(name): \(theirLine). " + UsWidgetText.t("Apri Come stai", "Open How are you")
    }

    private func person(_ p: UsWidgetModels.Person, face: String, name: String, line: String, size: CGFloat) -> some View {
        VStack(spacing: 2) {
            Spacer(minLength: 0)
            UsCharacterView(person: p, face: face, size: size)
            Text(verbatim: name).font(UsFonts.figtree(name.count > 12 ? 12 : 14, bold: true)).foregroundColor(UsPalette.ink(scheme)).lineLimit(1).minimumScaleFactor(0.75)
            Text(verbatim: line).font(UsFonts.figtree(12)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
    }
}

struct UsStatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("status"), provider: UsCardProvider(kind: "status")) { entry in
            UsFamily { UsStatusView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Come stai", "How are you"))
        .description(UsWidgetText.t("Come state tu e la tua persona: i vostri avatar con la faccia del momento. Dura 12 ore.",
                                    "How you and your person are: your avatars with the face of the moment. It lasts 12 hours."))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - Distanza e batteria

struct UsNoiView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let couple = UsWidgetModels.couple(entry.snapshot, now: entry.date)
        let partner = UsWidgetModels.partnerName(entry.snapshot)
        let name = partner.isEmpty ? UsWidgetText.t("La tua persona", "Your person") : partner
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let theirFace = UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face
        let number = couple.distanceNear ? "< 3" : couple.distanceText.split(separator: " ").first.map(String.init) ?? ""
        let unit = couple.distanceNear ? "km" : couple.distanceText.split(separator: " ").dropFirst().joined(separator: " ")
        let between = UsWidgetText.t("Tra voi", "Between you")
        Group {
            switch family {
            case .accessoryCircular:
                Gauge(value: Double(max(0, couple.batteryLevel)), in: 0...100) {
                    Text(verbatim: "km")
                } currentValueLabel: {
                    Text(verbatim: couple.distanceKnown ? number : "–")
                }
                .gaugeStyle(.accessoryCircular)
            case .accessoryRectangular:
                // Their avatar in grey, the distance, then their name with the battery.
                HStack(spacing: 6) {
                    UsCharacterView(person: them, face: theirFace, size: 40, mono: true)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: couple.distanceKnown ? "\(number) \(unit)" : UsWidgetText.t("Distanza non nota", "Distance unknown"))
                            .font(.headline).lineLimit(1).minimumScaleFactor(0.75)
                        Text(verbatim: couple.batteryShown ? "\(name) · \(couple.batteryLevel)%" : name).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    Spacer(minLength: 0)
                }
            case .systemMedium:
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 4) {
                        UsLabel(text: between, me: me)
                        Spacer(minLength: 2)
                        battery(couple)
                    }
                    Spacer(minLength: 0)
                    HStack(alignment: .bottom, spacing: 8) {
                        who(me, face: UsWidgetModels.face(entry.snapshot, me: true, now: entry.date).face, name: UsWidgetText.t("Tu", "You"))
                        VStack(spacing: 5) {
                            distance(number, unit, known: couple.distanceKnown, size: 34)
                            // The thread between you, with a small heart on it.
                            HStack(spacing: 5) {
                                Line().stroke(UsPalette.filo(scheme), style: StrokeStyle(lineWidth: 2, dash: [6, 5])).frame(height: 2)
                                UsPathShape(data: UsPaths.heart).fill(UsPalette.filo(scheme)).frame(width: 13, height: 13)
                                Line().stroke(UsPalette.filo(scheme), style: StrokeStyle(lineWidth: 2, dash: [6, 5])).frame(height: 2)
                            }
                            Text(verbatim: couple.distanceAgo).font(UsFonts.figtree(11)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .padding(.bottom, 20)
                        who(them, face: theirFace, name: name)
                    }
                }
            default:
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 4) {
                        UsLabel(text: between, me: me)
                        Spacer(minLength: 2)
                        battery(couple)
                    }
                    Spacer(minLength: 0)
                    distance(number, unit, known: couple.distanceKnown, size: 40)
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        UsCharacterView(person: them, face: theirFace, size: 36)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(verbatim: name).font(UsFonts.figtree(name.count > 10 ? 12 : 13, bold: true)).foregroundColor(UsPalette.ink(scheme))
                                .lineLimit(1).minimumScaleFactor(0.75)
                            if !couple.distanceAgo.isEmpty {
                                Text(verbatim: couple.distanceAgo).font(UsFonts.figtree(11)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.75)
                            }
                        }
                        Spacer(minLength: 0)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .accessoryCircular ? .center : .topLeading)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("noi", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL("noi"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken(couple, number: number, unit: unit, name: name))
    }

    private func spoken(_ couple: UsWidgetModels.Couple, number: String, unit: String, name: String) -> String {
        guard couple.distanceKnown else { return UsWidgetText.t("Distanza non ancora nota", "Distance not known yet") }
        let apart = UsWidgetText.t("Distanza tra voi \(number) \(unit)", "Distance between you \(number) \(unit)")
        guard couple.batteryShown else { return apart }
        return apart + UsWidgetText.t(". Batteria di \(name) \(couple.batteryLevel)%", ". \(name)’s battery \(couple.batteryLevel)%")
    }

    /// One of you two on the wide card: the avatar and, under it, the name on its own line.
    private func who(_ person: UsWidgetModels.Person, face: String, name: String) -> some View {
        VStack(spacing: 0) {
            UsCharacterView(person: person, face: face, size: 60)
            Text(verbatim: name).font(UsFonts.figtree(name.count > 10 ? 11 : 12, bold: true)).foregroundColor(UsPalette.ink(scheme))
                .lineLimit(1).minimumScaleFactor(0.75)
        }
        .frame(width: 78)
    }

    /// Their battery, a chip in the corner so their name has the whole row; ceralacca when it runs low.
    @ViewBuilder
    private func battery(_ couple: UsWidgetModels.Couple) -> some View {
        if couple.batteryShown {
            Text(verbatim: "\(couple.batteryLevel)%").font(UsFonts.figtree(12, bold: true))
                .foregroundColor(couple.batteryLevel <= UsWidgetModels.batteryLow && !couple.batteryCharging ? UsPalette.ceralacca : UsPalette.ink(scheme))
                .lineLimit(1)
                .padding(.horizontal, 8)
                .frame(height: 22)
                .background(Capsule().fill(UsPalette.chip(scheme)))
        }
    }

    @ViewBuilder
    private func distance(_ number: String, _ unit: String, known: Bool, size: CGFloat) -> some View {
        if known {
            HStack(alignment: .lastTextBaseline, spacing: 4) {
                Text(verbatim: number).font(UsFonts.fraunces(size)).foregroundColor(UsPalette.ink(scheme))
                Text(verbatim: unit).font(UsFonts.fraunces(size * 0.42, italic: true)).foregroundColor(UsPalette.ink(scheme))
            }
            .lineLimit(1).minimumScaleFactor(0.6)
        } else {
            Text(verbatim: UsWidgetText.t("Distanza non ancora nota", "Distance not known yet")).font(UsFonts.fraunces(15, italic: true)).foregroundColor(UsPalette.sub(scheme))
        }
    }

    private struct Line: Shape {
        func path(in rect: CGRect) -> Path {
            var p = Path()
            p.move(to: CGPoint(x: rect.minX, y: rect.midY))
            p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
            return p
        }
    }
}

struct UsNoiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("noi"), provider: UsCardProvider(kind: "noi")) { entry in
            UsFamily { UsNoiView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Distanza e batteria", "Distance and battery"))
        .description(UsWidgetText.t("La distanza tra voi e la batteria della tua persona. Mai dove siete.",
                                    "The distance between you and your person’s battery. Never where you are."))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - Lasciato per te

struct UsMessageView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let message = UsWidgetModels.message(entry.snapshot, now: entry.date)
        let partner = UsWidgetModels.partnerName(entry.snapshot)
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let theirFace = UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face
        // The names rule (14/12/2026): «Bea» on its own line, «ti ha lasciato una foto» under it.
        let named = !partner.isEmpty && !message.empty
        let sentence = named ? message.text.loweredFirst : message.text
        let said = message.empty ? message.text : (partner.isEmpty ? UsWidgetText.t("L’altra persona", "Your person") : partner) + " " + message.text.loweredFirst
        let title = UsWidgetText.t("Lasciato per te", "Left for you")
        Group {
            switch family {
            case .accessoryInline:
                Label {
                    Text(verbatim: message.empty ? UsWidgetText.t("Nessun Lasciato per te", "No Left for you yet") : said)
                } icon: {
                    Image(systemName: "envelope.fill")
                }
            case .accessoryCircular:
                letter.opacity(message.empty ? 0.4 : 1)
            case .accessoryRectangular:
                HStack(spacing: 8) {
                    letter.opacity(message.empty ? 0.4 : 1)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: named ? partner : title).font(.headline).lineLimit(1).minimumScaleFactor(0.75)
                        Text(verbatim: message.empty ? UsWidgetText.t("Ancora niente", "Nothing yet") : sentence).font(.caption).lineLimit(1).minimumScaleFactor(0.75)
                        if !message.empty && !message.when.isEmpty { Text(verbatim: message.when).font(.caption2).lineLimit(1) }
                    }
                    Spacer(minLength: 0)
                }
            case .systemMedium:
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        UsLabel(text: title, me: me)
                        words(named: named, partner: partner, sentence: sentence, when: message.when, name: 21, text: 14)
                        if !message.hint.isEmpty { Text(verbatim: message.hint).font(UsFonts.figtree(11)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1) }
                    }
                    Spacer(minLength: 0)
                    ZStack(alignment: .bottomLeading) {
                        UsEnvelope(edge: UsPalette.of(them, scheme)).frame(width: 124, height: 82).rotationEffect(.degrees(-4)).padding(.leading, 20)
                        // Who left it, by the envelope.
                        if !message.empty { UsCharacterView(person: them, face: theirFace, size: 48).offset(x: -6, y: 12) }
                    }
                }
            default:
                ZStack(alignment: .topLeading) {
                    words(named: named, partner: partner, sentence: sentence, when: message.when, name: 19, text: 13)
                    ZStack(alignment: .bottomLeading) {
                        UsEnvelope(edge: UsPalette.of(them, scheme)).frame(width: 104, height: 68).rotationEffect(.degrees(-5)).padding(.leading, message.empty ? 0 : 26)
                        if !message.empty { UsCharacterView(person: them, face: theirFace, size: 42).offset(x: -4, y: 4) }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom).offset(y: 24)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .accessoryCircular ? .center : .topLeading)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("message", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL(message.destination))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(message.empty ? message.text : said + (message.when.isEmpty ? "" : ", \(message.when)") + UsWidgetText.t(". Apri US", ". Open US"))
    }

    /// Their name in Fraunces on a line of its own, the sentence under it, then when.
    private func words(named: Bool, partner: String, sentence: String, when: String, name: CGFloat, text: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            if named {
                Text(verbatim: partner).font(UsFonts.fraunces(partner.count > 12 ? name - 3 : name)).foregroundColor(UsPalette.ink(scheme))
                    .lineLimit(1).minimumScaleFactor(0.75)
                Text(verbatim: sentence).font(UsFonts.figtree(text)).foregroundColor(UsPalette.ink(scheme)).lineLimit(2).minimumScaleFactor(0.8)
            } else {
                Text(verbatim: sentence).font(UsFonts.fraunces(name - 2)).foregroundColor(UsPalette.ink(scheme)).lineLimit(3).minimumScaleFactor(0.8)
            }
            if !when.isEmpty { Text(verbatim: when).font(UsFonts.figtree(11)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1) }
        }
    }

    /// The envelope of the lock screen: its outline in the one tint.
    private var letter: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 4).stroke(lineWidth: 3).frame(width: 34, height: 24)
            Path { p in p.move(to: CGPoint(x: 2, y: 2)); p.addLine(to: CGPoint(x: 17, y: 13)); p.addLine(to: CGPoint(x: 32, y: 2)) }
                .stroke(style: StrokeStyle(lineWidth: 3, lineJoin: .round)).frame(width: 34, height: 24)
        }
    }
}

extension String {
    var capitalizedFirst: String { String(prefix(1)).uppercased() + String(dropFirst()) }
    /// «Ti ha lasciato una foto» after a name: «ti ha lasciato una foto».
    var loweredFirst: String { String(prefix(1)).lowercased() + String(dropFirst()) }
}

struct UsMessageWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("message"), provider: UsCardProvider(kind: "message")) { entry in
            UsFamily { UsMessageView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Lasciato per te", "Left for you"))
        .description(UsWidgetText.t("Il Lasciato per te ancora chiuso: solo che cosa è e quando.",
                                    "Left for you, still closed: only what it is and when."))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Ricordi

struct UsMemoriesView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let model = UsWidgetModels.memories(entry.snapshot, now: entry.date)
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let picture = entry.images[family == .systemSmall ? "memories" : "memories_wide"]
        let empty = entry.snapshot == nil ? UsWidgetText.t("Apri US per collegarlo", "Open US to connect it")
            : UsWidgetText.t("I vostri ricordi appariranno qui", "Your memories will appear here")
        let memories = UsWidgetText.t("Ricordi", "Memories")
        Group {
            if let picture = picture, model.shown {
                if family == .systemMedium {
                    HStack(spacing: 8) {
                        Image(uiImage: picture).resizable().aspectRatio(contentMode: .fit).frame(maxHeight: .infinity)
                        VStack(alignment: .leading, spacing: 6) {
                            UsLabel(text: memories, me: me)
                            Text(verbatim: model.pill.isEmpty ? model.title : model.pill).font(UsFonts.fraunces(21)).foregroundColor(UsPalette.ink(scheme)).lineLimit(2)
                            Text(verbatim: model.pill.isEmpty ? model.line : [model.title, model.line].filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(UsFonts.figtree(12)).foregroundColor(UsPalette.sub(scheme)).lineLimit(2)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.vertical, -8)
                } else {
                    // The polaroids, and you two in the corner: whose memories these are.
                    ZStack(alignment: .bottomTrailing) {
                        Image(uiImage: picture).resizable().aspectRatio(contentMode: .fit)
                            .padding(EdgeInsets(top: -8, leading: -8, bottom: 6, trailing: 8))
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        UsDuo(me: me, them: them,
                              myFace: UsWidgetModels.face(entry.snapshot, me: true, now: entry.date).face,
                              theirFace: UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face, size: 28)
                            .offset(x: 8, y: 8)
                    }
                }
            } else {
                Text(verbatim: empty).font(UsFonts.fraunces(16, italic: true)).foregroundColor(UsPalette.sub(scheme))
                    .multilineTextAlignment(.center).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("memories", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL("memories"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(model.shown ? "\(model.pill.isEmpty ? memories : model.pill): \(model.title). " + UsWidgetText.t("Apri Ricordi", "Open Memories") : empty)
    }
}

struct UsMemoriesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("memories"), provider: UsCardProvider(kind: "memories")) { entry in
            UsFamily { UsMemoriesView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Ricordi", "Memories"))
        .description(UsWidgetText.t("Le vostre foto di questo giorno, un anno fa. Altrimenti le più recenti.",
                                    "Your photos from this day a year ago. Otherwise the latest ones."))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Lavagna

struct UsLavagnaView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let model = UsWidgetModels.lavagna(entry.snapshot, now: entry.date)
        let me = UsWidgetModels.person(entry.snapshot, me: true)
        let them = UsWidgetModels.person(entry.snapshot, me: false)
        let drawing = entry.images[scheme == .dark ? "lavagna_night" : "lavagna"]
        let empty = entry.snapshot == nil ? UsWidgetText.t("Apri US per collegarlo", "Open US to connect it")
            : UsWidgetText.t("Disegnate qualcosa sulla lavagna", "Draw something on the board")
        let board = UsWidgetText.t("Lavagna", "Board")
        VStack(alignment: .leading, spacing: 6) {
            if family == .systemMedium { UsLabel(text: board, me: me) }
            Group {
                if let drawing = drawing, model.shown {
                    Image(uiImage: drawing).resizable().aspectRatio(contentMode: .fit)
                } else {
                    Text(verbatim: empty).font(UsFonts.fraunces(16, italic: true)).foregroundColor(UsPalette.sub(scheme)).multilineTextAlignment(.center)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            HStack(spacing: 6) {
                // Who drew last: their avatar, their name (on the wide one) and when, in a chip.
                if model.shown && !model.line.isEmpty {
                    HStack(spacing: 4) {
                        if model.by == "me" || model.by == "partner" {
                            UsCharacterView(person: model.by == "me" ? me : them,
                                            face: UsWidgetModels.face(entry.snapshot, me: model.by == "me", now: entry.date).face, size: 22)
                        }
                        if family == .systemMedium && !model.who.isEmpty {
                            Text(verbatim: model.who).font(UsFonts.figtree(12, bold: true)).foregroundColor(UsPalette.ink(scheme))
                                .lineLimit(1).minimumScaleFactor(0.75)
                        }
                        if !model.when.isEmpty {
                            Text(verbatim: model.when).font(UsFonts.figtree(11)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).fixedSize()
                        }
                    }
                    .padding(.leading, 5)
                    .padding(.trailing, 10)
                    .frame(height: 30)
                    .background(Capsule().fill(UsPalette.chip(scheme)))
                }
                Spacer(minLength: 4)
                if family == .systemMedium {
                    UsPill(text: UsWidgetText.t("Disegna", "Draw"), me: me, them: them, icon: UsPaths.pencil)
                } else {
                    ZStack {
                        Circle().fill(UsPalette.blend(me, them, scheme))
                        UsPathShape(data: UsPaths.pencil).fill(UsPalette.onPill(scheme)).frame(width: 17, height: 17)
                    }
                    .frame(width: 36, height: 36)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .usLegacyContentPadding()
        .usCard(family, board: true)
        .widgetURL(UsWidgetShared.openURL("lavagna"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(model.shown
            ? UsWidgetText.t("Lavagna, ultimo tratto: \(model.line). Apri la lavagna", "Board, last stroke: \(model.line). Open the board")
            : "\(board): \(empty)" as String)
    }
}

struct UsLavagnaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("lavagna"), provider: UsCardProvider(kind: "lavagna")) { entry in
            UsFamily { UsLavagnaView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Lavagna", "Board"))
        .description(UsWidgetText.t("L’ultimo disegno sulla vostra lavagna. Toccalo per disegnare.",
                                    "The last drawing on your board. Tap it to draw."))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Post-it

struct UsPostitView: View {
    let entry: UsCardEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let model = UsWidgetModels.postit(entry.snapshot)
        let more = family == .systemMedium && model.second != nil ? model.more - 1 : model.more
        ZStack(alignment: .bottomTrailing) {
            HStack(spacing: 14) {
                note(model.first, turn: family == .systemMedium ? -2 : 2)
                if family == .systemMedium {
                    if let second = model.second { note(second, turn: 2.5) } else { Color.clear }
                }
            }
            if more > 0 {
                Text(verbatim: "+\(more)").font(UsFonts.figtree(11, bold: true)).foregroundColor(UsPalette.sub(scheme)).offset(x: 8, y: 10)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .usLegacyContentPadding()
        .usCard(family, glow: UsCards.glow("postit", family, entry.snapshot))
        .widgetURL(UsWidgetShared.openURL("postit"))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken(model))
    }

    private func spoken(_ model: UsWidgetModels.Postit) -> String {
        let more = model.more > 0 ? UsWidgetText.t(". Altri \(model.more) sulla bacheca", ". \(model.more) more on the board") : ""
        return UsWidgetText.t("Post-it: ", "Sticky note: ") + model.first.text + more + UsWidgetText.t(". Apri la bacheca", ". Open the board")
    }

    private func note(_ note: UsWidgetModels.Note, turn: Double) -> some View {
        let by: UsWidgetModels.Person? = note.by == "me" ? UsWidgetModels.person(entry.snapshot, me: true)
            : note.by == "partner" ? UsWidgetModels.person(entry.snapshot, me: false) : nil
        return ZStack(alignment: .top) {
            // Signed by the avatar of whoever wrote it, so the words keep three lines.
            Text(verbatim: note.text).font(UsFonts.fraunces(16, italic: true)).foregroundColor(UsPalette.paperInk)
                .lineLimit(by == nil ? 4 : 3).minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .padding(EdgeInsets(top: 18, leading: 12, bottom: by == nil ? 10 : 26, trailing: 10))
                .background(UnevenRoundedPostit().fill(UsPalette.postit(note.color)))
                .shadow(color: .black.opacity(0.25), radius: 5, y: 3)
            if let by = by {
                UsTape(color: UsPalette.of(by, scheme)).offset(y: -8).rotationEffect(.degrees(turn * 1.5))
                UsCharacterView(person: by, face: UsWidgetModels.face(entry.snapshot, me: by.me, now: entry.date).face, size: 28)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    .offset(x: 6, y: 2)
            }
        }
        .rotationEffect(.degrees(turn))
    }

    /// The post-it's corners: 4, 4, 14 bottom right, 4 (couple-notes.css).
    private struct UnevenRoundedPostit: Shape {
        func path(in r: CGRect) -> Path {
            var p = Path()
            let small: CGFloat = 4, big: CGFloat = 14
            p.move(to: CGPoint(x: r.minX + small, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX - small, y: r.minY))
            p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.minY + small), control: CGPoint(x: r.maxX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.maxY - big))
            p.addQuadCurve(to: CGPoint(x: r.maxX - big, y: r.maxY), control: CGPoint(x: r.maxX, y: r.maxY))
            p.addLine(to: CGPoint(x: r.minX + small, y: r.maxY))
            p.addQuadCurve(to: CGPoint(x: r.minX, y: r.maxY - small), control: CGPoint(x: r.minX, y: r.maxY))
            p.addLine(to: CGPoint(x: r.minX, y: r.minY + small))
            p.addQuadCurve(to: CGPoint(x: r.minX + small, y: r.minY), control: CGPoint(x: r.minX, y: r.minY))
            p.closeSubpath()
            return p
        }
    }
}

struct UsPostitWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("postit"), provider: UsCardProvider(kind: "postit")) { entry in
            UsFamily { UsPostitView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Post-it", "Sticky note"))
        .description(UsWidgetText.t("L’ultimo post-it della vostra bacheca. Toccalo per aprirla.",
                                    "The latest sticky note on your board. Tap it to open the board."))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - A sample couple for the widget gallery of iOS (placeholder and previews)

enum UsSample {
    /// Generic: no real name (the widgets say «La tua persona»), the app's two
    /// starting avatars (Lui for the ball, Lei for the square), never the old shapes.
    static var snapshot: [String: Any] {
        let now = Date()
        func at(_ minutes: Double) -> String { UsWidgetContract.format(now.addingTimeInterval(minutes * 60)) }
        let today = UsWidgetModels.romeToday(now)
        return [
            "schemaVersion": 2,
            "think": ["partnerName": "", "todayCount": 12, "todayDate": today] as [String: Any],
            "couple": [
                "startedOn": "2026-05-15", "distanceText": "12 km", "distanceAt": at(-10), "batteryLevel": 78, "batteryAt": at(-10),
                "characters": ["me": ["shape": "palla", "color": "#ff7c96", "day": "#e7a1ab"],
                               "partner": ["shape": "quadrato", "color": "#a98bff", "day": "#ab9ddb"]]
            ] as [String: Any],
            "daily": ["date": today, "state": "your_turn",
                      "question": UsWidgetText.t("Quale piccolo momento vorresti rivivere insieme?", "Which little moment would you like to relive together?")],
            "left": ["kind": "photo", "at": at(-10)],
            "memories": ["state": "ready", "date": "2025-11-02", "day": today, "label": UsWidgetText.t("I più recenti", "The latest"),
                         "title": UsWidgetText.t("Al bar sotto casa", "At the café downstairs"), "count": 4, "stack": 2] as [String: Any],
            "lavagna": ["state": "ready", "by": "partner", "at": at(-60)],
            "postit": ["state": "ready", "text": UsWidgetText.t("prenotare la cena di sabato", "book dinner for Saturday"), "color": "yellow", "by": "partner", "more": 2,
                       "second": ["text": UsWidgetText.t("comprare le lucine per il balcone", "buy fairy lights for the balcony"), "color": "pink", "by": "me"]] as [String: Any],
            "status": ["me": ["status": "felice", "form": "m", "at": at(-60), "until": at(660)],
                       "partner": ["status": "innamorato", "form": "f", "at": at(-120), "until": at(600)]]
        ]
    }
}
