import AppIntents
import SwiftUI
import WidgetKit

/// Ti penso (UsThinkWidgetProvider on Android). Ti penso B (founder,
/// 14/12/2026; tavola L2zSBMXUVhYHJ6FEbdPQTh): the widget is the avatar of
/// the person you think of, with the face of the moment and how they are;
/// «Pensa a» above their name, which keeps a line of its own. The heart from
/// your colour to theirs (the only place where the two blend) sits in the
/// corner and counts: «×7» inside while the taps add up, a tick and «Inviato
/// ×7» when it left. Their thought, still unanswered: their avatar in love,
/// «5 min fa», their name, «ti ha pensato 5 volte». The medium adds «oggi 12
/// tra voi». On iOS 17+ every tap is counted from the widget (App Intent); on
/// iOS 16, or when not linked, the tap opens US on Ti penso. On the lock
/// screen: the heart in a circle (their avatar when they think of you), or
/// one line above the clock.
struct UsThinkEntry: TimelineEntry {
    let date: Date
    let model: UsWidgetModels.Think
    var snapshot: [String: Any]?
}

struct UsThinkProvider: TimelineProvider {
    func placeholder(in context: Context) -> UsThinkEntry {
        var model = UsWidgetModels.Think()
        model.canSend = true
        model.line = UsWidgetText.t("Manda un pensiero", "Send a thought")
        return UsThinkEntry(date: Date(), model: model, snapshot: UsSample.snapshot)
    }

    func getSnapshot(in context: Context, completion: @escaping (UsThinkEntry) -> Void) {
        if context.isPreview { return completion(placeholder(in: context)) }
        completion(entries(now: Date()).first ?? placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<UsThinkEntry>) -> Void) {
        let now = Date()
        let list = entries(now: now)
        let faces = [UsWidgetModels.face(list.first?.snapshot, me: true, now: now).next,
                     UsWidgetModels.face(list.first?.snapshot, me: false, now: now).next]
        completion(Timeline(entries: list, policy: .after(usNextChange(faces, now: now))))
    }

    /// Now, then every moment the heart changes by itself ("Inviato" ends, "10 min fa" moves on).
    private func entries(now: Date) -> [UsThinkEntry] {
        let store = UsWidgetStore.shared()
        let owner = store?.owner() ?? ""
        let snapshot = store?.readSnapshot()
        let action = store?.readAction()
        let hasCredential = !owner.isEmpty && !UsWidgetCredentials().readToken(owner).isEmpty
        var result: [UsThinkEntry] = []
        var cursor = now
        while result.count < 8 {
            let model = UsWidgetModels.think(snapshot, action: action, hasCredential: hasCredential, now: cursor)
            result.append(UsThinkEntry(date: cursor, model: model, snapshot: snapshot))
            guard let next = model.nextChange, next > cursor else { break }
            cursor = next
        }
        return result
    }
}

@available(iOS 17.0, *)
struct UsThinkIntent: AppIntent {
    static var title: LocalizedStringResource = "Ti penso"
    static var description = IntentDescription("Manda un Ti penso alla tua persona.")
    static var openAppWhenRun = false
    static var isDiscoverable = false

    func perform() async throws -> some IntentResult {
        await UsThinkSender.send()
        return .result()
    }
}

struct UsThinkWidgetView: View {
    let entry: UsThinkEntry
    let family: WidgetFamily
    @Environment(\.colorScheme) private var scheme

    private var model: UsWidgetModels.Think { entry.model }
    private var partner: String { UsWidgetModels.partnerName(entry.snapshot) }
    private var me: UsWidgetModels.Person { UsWidgetModels.person(entry.snapshot, me: true) }
    private var them: UsWidgetModels.Person { UsWidgetModels.person(entry.snapshot, me: false) }
    /// Their face of the moment: their Come stai, asleep from 22 to 6.
    private var theirFace: String { UsWidgetModels.face(entry.snapshot, me: false, now: entry.date).face }
    /// «Felice · da 1 ora», «dorme», or nothing: how they are, under their name.
    private var theirStatus: String {
        if theirFace == "dorme" { return UsWidgetText.t("dorme", "asleep") }
        let status = UsWidgetModels.statusPerson(entry.snapshot, me: false, now: entry.date)
        return status.shown ? status.line : ""
    }
    /// What the widget says around their avatar, and what the heart shows.
    private var face: UsWidgetModels.ThinkFace { UsWidgetModels.thinkFace(model, partner: partner, theirStatus: theirStatus) }
    /// Their thought is waiting for an answer.
    private var got: Bool { !model.done && model.unanswered }
    /// Ti penso ×N (27/11/2026): their Ti penso of several taps.
    private var many: Bool { got && model.receivedTaps > 1 }
    /// «Bea ti pensa», «Ti pensa» without a name.
    private var thinking: String {
        partner.isEmpty ? UsWidgetText.t("Ti pensa", "Thinking of you")
            : partner + UsWidgetText.t(" ti pensa", " is thinking of you")
    }
    /// The lock screen's short form: «×3» while counting or just sent, «×5» for theirs.
    private var shortCount: String? {
        if model.done && model.taps > 1 { return "×\(model.taps)" }
        if many { return "×\(model.receivedTaps)" }
        return nil
    }

    var body: some View {
        tappable
            .usLegacyContentPadding()
            .usCard(family, glow: UsCards.glow("think", family, entry.snapshot))
    }

    @ViewBuilder
    private var tappable: some View {
        if #available(iOS 17.0, *) {
            if model.canSend {
                Button(intent: UsThinkIntent()) { content }
                    .buttonStyle(.plain)
            } else {
                content.widgetURL(UsWidgetShared.openURL("think"))
            }
        } else {
            content.widgetURL(UsWidgetShared.openURL("think"))
        }
    }

    @ViewBuilder
    private var content: some View {
        let dim = !model.canSend || (model.busy && !model.done)
        Group {
            switch family {
            case .accessoryCircular:
                if let short = shortCount {
                    VStack(spacing: 1) {
                        UsPathShape(data: UsPaths.heart).fill(.primary).frame(width: 22, height: 22)
                        Text(verbatim: short).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                    }
                } else if got {
                    // «Bea ti pensa»: their avatar in love, in grey like the rest of the lock screen.
                    UsCharacterView(person: them, face: "innamorato", size: 46, mono: true)
                } else {
                    UsPathShape(data: UsPaths.heart).fill(.primary).frame(width: 30, height: 30).opacity(dim ? 0.55 : 1)
                }
            case .accessoryInline:
                Label {
                    Text(verbatim: inlineText)
                } icon: {
                    Image(systemName: "heart.fill")
                }
            case .systemMedium:
                medium
            default:
                small
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
        .accessibilityAddTraits(.isButton)
    }

    /// The 2x2: their avatar is the widget, the words under it, the heart in the corner.
    private var small: some View {
        let said = face
        let counting = said.heart == "count"
        return ZStack(alignment: .topTrailing) {
            VStack(spacing: 0) {
                UsCharacterView(person: them, face: got ? "innamorato" : theirFace, size: 76)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                words(said, name: UsFonts.figtree(said.name.count > 13 ? 13 : 15, bold: true), caption: 11, alignment: .center)
                    .frame(maxWidth: .infinity)
                    .frame(height: 48)
            }
            UsThinkHeart(me: me, them: them, state: said.heart, count: said.count)
                .frame(width: counting ? 52 : 28, height: counting ? 52 : 28)
                .offset(x: 4, y: -4)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The 4x2: their avatar, the words beside it with «oggi 12 tra voi», the heart at the end.
    private var medium: some View {
        let said = face
        let today = UsWidgetModels.thinkCount(entry.snapshot, now: entry.date)
        // «oggi 12 tra voi» on a line of its own: joined to «Innamorata · da 1 ora»
        // it was cut with «…» (galleria iPhone, 14/12/2026).
        let extra = said.heart == "idle" && today > 0 ? UsWidgetModels.thinkToday(today) : ""
        return HStack(spacing: 10) {
            UsCharacterView(person: them, face: got ? "innamorato" : theirFace, size: 96)
            words(said, name: UsFonts.fraunces(said.name.count > 12 ? 18 : 22), caption: 12, alignment: .leading, extra: extra)
            Spacer(minLength: 0)
            UsThinkHeart(me: me, them: them, state: said.heart, count: said.count)
                .frame(width: 54, height: 54)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The names rule (founder, 14/12/2026): the name on a line of its own, never
    /// a nickname; it shrinks a little when long, and only the name may end in «…».
    private func words(_ said: UsWidgetModels.ThinkFace, name: Font, caption: CGFloat, alignment: HorizontalAlignment, extra: String = "") -> some View {
        VStack(alignment: alignment, spacing: 1) {
            if !said.over.isEmpty {
                Text(verbatim: said.over).font(UsFonts.figtree(caption)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1)
            }
            Text(verbatim: said.name).font(name).foregroundColor(UsPalette.ink(scheme)).lineLimit(1).minimumScaleFactor(0.75)
            if !said.under.isEmpty {
                Text(verbatim: said.under).font(UsFonts.figtree(caption)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.8)
            }
            if !extra.isEmpty {
                Text(verbatim: extra).font(UsFonts.figtree(caption)).foregroundColor(UsPalette.sub(scheme)).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }

    /// Above the clock: «Bea ti pensa · 5 min fa», «Ti penso ×3», «Inviato ×3», «Pensa a Bea».
    private var inlineText: String {
        if got { return "\(thinking)\(many ? " ×\(model.receivedTaps)" : "")\(model.when.isEmpty ? "" : " · " + model.when)" }
        if model.counting { return UsWidgetText.t("Ti penso ", "Thinking of you ") + model.line }
        if model.done { return model.line }
        return partner.isEmpty ? UsWidgetText.t("Ti penso", "Thinking of you") : UsWidgetText.t("Pensa a ", "Think of ") + partner
    }

    private var accessibilityText: String {
        let said = model.canSend ? UsWidgetText.t("Tocca per mandare un Ti penso", "Tap to send a Thinking of you") : UsWidgetText.t("Apri US", "Open US")
        guard !model.line.isEmpty else { return said }
        return model.line + (model.when.isEmpty ? "" : ", " + model.when) + ". " + said
    }
}

struct UsThinkWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: UsWidgetShared.widgetKind("think"), provider: UsThinkProvider()) { entry in
            UsFamily { UsThinkWidgetView(entry: entry, family: $0) }
        }
        .configurationDisplayName(UsWidgetText.t("Ti penso", "Thinking of you"))
        .description(UsWidgetText.t("Un pensiero con un tocco, anche con US chiusa.", "A thought in one tap, even when US is closed."))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryInline])
    }
}

/// Il Controllo «Ti penso» (iOS 18; tavola del blocca schermo): on the lock
/// screen in place of the torch, in Control Centre or on the Action button,
/// one press and the heart goes, without opening US.
@available(iOS 18.0, *)
struct UsThinkControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "us.control.think") {
            ControlWidgetButton(action: UsThinkIntent()) {
                Label {
                    Text(verbatim: UsWidgetText.t("Ti penso", "Thinking of you"))
                } icon: {
                    Image(systemName: "heart.fill")
                }
            }
        }
        .displayName("\(UsWidgetText.t("Ti penso", "Thinking of you"))")
        .description("\(UsWidgetText.t("Un tocco e la tua persona sente il cuore.", "One tap and your person feels the heart."))")
    }
}
