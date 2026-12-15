import Foundation

/// Widget storage in the App Group (iOS twin of UsWidgetStore.java), read by
/// the widget extension and written by the app. Excluded from backups.
///
/// Three separate kinds of data, separately cleared:
///  - semantic shared state: snapshot-v2.json (written by the WebView);
///  - action state: think-action-v1.json (owned by the native send path);
///  - cached private media: media/photo-<key>.jpg and the round portraits.
/// The send token lives only in the shared Keychain (UsWidgetCredentials).
/// Everything is bound to an account hash; a different account wipes it all.
final class UsWidgetStore {
    static let maxPhotoBytes = 2 * 1024 * 1024
    static let maxPhotos = 3
    /// "me" and "partner": the round portraits; "memories", "memories_wide": the
    /// stack of Ricordi a pila; "lavagna", "lavagna_night": the couple's drawing.
    static let portraitSlots = ["pair", "me", "partner", "memories", "memories_wide", "lavagna", "lavagna_night"]
    /// Gli avatar (11/12/2026): each person's head as US paints it, one small
    /// transparent picture per face (avatar_me_felice, avatar_partner_dorme...).
    static let avatarSlots: [String] = UsCharacterShapes.avatarFaces.map { UsWidgetStore.avatarSlot(me: true, face: $0) }
        + UsCharacterShapes.avatarFaces.map { UsWidgetStore.avatarSlot(me: false, face: $0) }
    static let maxAvatarBytes = 256 * 1024

    static func avatarSlot(me: Bool, face: String) -> String { "avatar_\(me ? "me" : "partner")_\(face)" }

    let directory: URL
    private let media: URL
    private let lock = NSLock()
    /// Ti penso ×N: every store instance (UsWidgetStore.shared() makes a new
    /// one per intent) counts taps under this one lock.
    private static let burstLock = NSLock()

    /// The App Group store; nil when the group is not in the entitlements (unsigned builds).
    static func shared() -> UsWidgetStore? {
        guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: UsWidgetShared.appGroup) else { return nil }
        return UsWidgetStore(directory: container.appendingPathComponent("Library/us-widget", isDirectory: true))
    }

    init(directory: URL) {
        self.directory = directory
        self.media = directory.appendingPathComponent("media", isDirectory: true)
        try? FileManager.default.createDirectory(at: media, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var url = directory
        try? url.setResourceValues(values)
    }

    private func file(_ name: String) -> URL { directory.appendingPathComponent(name) }
    private func mediaFile(_ name: String) -> URL { media.appendingPathComponent(name) }

    // MARK: - Account

    @discardableResult
    func activateAccount(_ ownerHash: String) -> Bool {
        guard UsWidgetContract.validOwner(ownerHash) else { return false }
        lock.lock(); defer { lock.unlock() }
        let current = ownerLocked()
        if !current.isEmpty && current != ownerHash { wipeAccountData() }
        return write(file("owner-v1.txt"), Data(ownerHash.utf8))
    }

    func owner() -> String {
        lock.lock(); defer { lock.unlock() }
        return ownerLocked()
    }

    private func ownerLocked() -> String {
        let value = readText(file("owner-v1.txt")).trimmingCharacters(in: .whitespacesAndNewlines)
        return UsWidgetContract.validOwner(value) ? value : ""
    }

    func clearAll() {
        lock.lock(); defer { lock.unlock() }
        wipeAccountData()
        remove(file("owner-v1.txt"))
    }

    private func wipeAccountData() {
        remove(file("snapshot-v2.json"))
        remove(file("think-action-v1.json"))
        remove(file("think-history-v1.json"))
        remove(mediaFile("photo-meta.json"))
        let names = (try? FileManager.default.contentsOfDirectory(atPath: media.path)) ?? []
        for name in names where name.hasPrefix("photo-") && name.hasSuffix(".jpg") { remove(mediaFile(name)) }
        for slot in Self.portraitSlots + Self.avatarSlots {
            remove(portraitFile(slot))
            remove(portraitMetaFile(slot))
        }
    }

    // MARK: - Semantic snapshot

    @discardableResult
    func write(snapshot input: [String: Any]) -> Bool {
        guard let normalized = UsWidgetContract.normalize(input) else { return false }
        lock.lock(); defer { lock.unlock() }
        let owner = ownerLocked()
        guard !owner.isEmpty, owner == (normalized["ownerHash"] as? String),
              let data = try? JSONSerialization.data(withJSONObject: normalized) else { return false }
        guard write(file("snapshot-v2.json"), data) else { return false }
        // The photo cache follows the snapshot: only the photos it names stay.
        prunePhotos(UsWidgetContract.object(normalized["photo"]))
        return true
    }

    /// Widget signals (27/11/2026): the other person's new look, from a background push for this
    /// account only. Validated again by UsWidgetContract.character; nothing else in the snapshot moves.
    @discardableResult
    func writePartnerLook(ownerHash: String, look: [String: Any]) -> Bool {
        guard UsWidgetContract.validOwner(ownerHash), var snapshot = readSnapshot(),
              (snapshot["ownerHash"] as? String) == ownerHash else { return false }
        var couple = UsWidgetContract.object(snapshot["couple"])
        var characters = UsWidgetContract.object(couple["characters"])
        characters["partner"] = UsWidgetContract.character(look)
        couple["characters"] = characters
        snapshot["couple"] = couple
        return write(snapshot: snapshot)
    }

    /// Widget in tempo reale (03/12/2026): their newer Ti penso from a signal, with its taps.
    /// Only a later instant replaces the one the snapshot holds.
    @discardableResult
    func writePartnerThink(ownerHash: String, at: String, taps: String) -> Bool {
        guard UsWidgetContract.validOwner(ownerHash), var snapshot = readSnapshot(),
              (snapshot["ownerHash"] as? String) == ownerHash,
              let incoming = UsWidgetContract.instant(at) else { return false }
        var think = UsWidgetContract.object(snapshot["think"])
        if let known = UsWidgetContract.instant(UsWidgetContract.string(think["lastReceivedAt"])), incoming <= known { return false }
        think["lastReceivedAt"] = UsWidgetContract.format(incoming)
        think["lastReceivedTaps"] = max(1, min(UsWidgetModels.maxTaps, Int(taps.trimmingCharacters(in: .whitespaces)) ?? 1))
        snapshot["think"] = think
        return write(snapshot: snapshot)
    }

    /// Widget in tempo reale (03/12/2026): what widget-board-read answered for this owner. The
    /// lavagna's two pictures first (light and dark paper), then the snapshot, normalized like the
    /// app's own write; a picture that is not one leaves everything as it was.
    @discardableResult
    func writeBoard(ownerHash: String, kind: String, answer: [String: Any]) -> Bool {
        guard ["lavagna", "postit"].contains(kind), UsWidgetContract.validOwner(ownerHash),
              UsWidgetContract.bool(answer["ready"]), UsWidgetContract.string(answer["kind"]) == kind,
              let payload = answer["payload"] as? [String: Any],
              var snapshot = readSnapshot(), (snapshot["ownerHash"] as? String) == ownerHash else { return false }
        if kind == "lavagna" && UsWidgetContract.string(payload["state"]) == "ready" {
            guard let light = Data(base64Encoded: UsWidgetContract.string(answer["light"])),
                  let dark = Data(base64Encoded: UsWidgetContract.string(answer["dark"])),
                  writePortrait(ownerHash: ownerHash, slot: "lavagna", bytes: light),
                  writePortrait(ownerHash: ownerHash, slot: "lavagna_night", bytes: dark) else { return false }
        }
        snapshot[kind] = payload
        return write(snapshot: snapshot)
    }

    /// Come stai che conta (D13): the other person's Come stai from a widget signal, validated, same owner.
    func writePartnerStatus(ownerHash: String, status: [String: Any]) -> Bool {
        guard UsWidgetContract.validOwner(ownerHash), var snapshot = readSnapshot(),
              (snapshot["ownerHash"] as? String) == ownerHash else { return false }
        var all = UsWidgetContract.object(snapshot["status"])
        all["partner"] = UsWidgetContract.statusPerson(status)
        snapshot["status"] = all
        return write(snapshot: snapshot)
    }

    func readSnapshot() -> [String: Any]? {
        lock.lock(); defer { lock.unlock() }
        guard let data = try? Data(contentsOf: file("snapshot-v2.json")),
              let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let normalized = UsWidgetContract.normalize(json) else { return nil }
        let owner = ownerLocked()
        guard !owner.isEmpty, owner == (normalized["ownerHash"] as? String) else { return nil }
        return normalized
    }

    // MARK: - Ti penso action state

    func readAction() -> [String: Any]? {
        lock.lock(); defer { lock.unlock() }
        return readActionLocked()
    }

    private func readActionLocked() -> [String: Any]? {
        guard let data = try? Data(contentsOf: file("think-action-v1.json")),
              let action = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        let owner = ownerLocked()
        guard !owner.isEmpty, owner == (action["ownerHash"] as? String) else { return nil }
        return action
    }

    /// Records the action status; keeps the pending action id for idempotent retries.
    /// reply: the tap answered the partner's thought ("Ricambiato", not "Inviato").
    /// taps (Ti penso ×N): the burst's taps; nil keeps those of the same action id.
    @discardableResult
    func writeAction(status: String, actionId: String, reply: Bool? = nil, taps: Int? = nil, now: Date = Date()) -> Bool {
        lock.lock(); defer { lock.unlock() }
        return writeActionLocked(status: status, actionId: actionId, reply: reply, taps: taps, tap: nil, now: now)
    }

    private func writeActionLocked(status: String, actionId: String, reply: Bool?, taps: Int?, tap: String?, now: Date) -> Bool {
        let owner = ownerLocked()
        guard !owner.isEmpty else { return false }
        let previous = readActionLocked()
        let stamp = UsWidgetContract.format(now)
        let sameBurst = UsWidgetContract.string(previous?["actionId"]) == actionId
        var next: [String: Any] = [
            "ownerHash": owner,
            "status": status,
            "at": stamp,
            "actionId": actionId,
            "sentAt": status == "sent" ? stamp : UsWidgetContract.string(previous?["sentAt"]),
            "reply": reply ?? UsWidgetContract.bool(previous?["reply"]),
            "taps": max(1, min(UsWidgetModels.maxTaps, taps ?? (sameBurst ? UsWidgetContract.taps(previous?["taps"]) : 1)))
        ]
        if let tap = tap { next["tap"] = tap }
        // A send in flight (03/12/2026): kept across the taps of the next burst until it answers.
        if status == "sending" { next["flightAt"] = stamp }
        else if let flight = previous?["flightAt"] as? String, !flight.isEmpty, !Self.answers(status) { next["flightAt"] = flight }
        guard let data = try? JSONSerialization.data(withJSONObject: next) else { return false }
        return write(file("think-action-v1.json"), data)
    }

    /// Ti penso ×N (27/11/2026): one more tap, atomically (taps in a row run
    /// as intents at the same time). Each tap gets its own id; only the burst's
    /// last tap may send (claimBurst). nil without an account.
    func countTap(replyIfNew: Bool, now: Date = Date()) -> (tap: UsWidgetModels.Tap, tapId: String)? {
        Self.burstLock.lock(); defer { Self.burstLock.unlock() }
        lock.lock(); defer { lock.unlock() }
        let tap = UsWidgetModels.tap(previous: readActionLocked(), replyIfNew: replyIfNew, now: now)
        let tapId = UUID().uuidString.lowercased()
        guard writeActionLocked(status: "counting", actionId: tap.actionId, reply: tap.reply, taps: tap.taps, tap: tapId, now: now) else { return nil }
        return (tap, tapId)
    }

    /// The burst's last tap: still counting, the same burst and this very tap
    /// (no tap came after it). The burst becomes "sending" and its taps are
    /// returned; nil when a later tap will send it, or nothing is owed.
    func claimBurst(actionId: String, tapId: String, now: Date = Date()) -> Int? {
        Self.burstLock.lock(); defer { Self.burstLock.unlock() }
        lock.lock(); defer { lock.unlock() }
        guard let action = readActionLocked(), UsWidgetContract.string(action["status"]) == "counting",
              UsWidgetContract.string(action["actionId"]) == actionId,
              UsWidgetContract.string(action["tap"]) == tapId else { return nil }
        let taps = UsWidgetContract.taps(action["taps"])
        guard writeActionLocked(status: "sending", actionId: actionId, reply: UsWidgetContract.bool(action["reply"]), taps: taps, tap: nil, now: now) else { return nil }
        return taps
    }

    /// A server answer (not a tap): it ends the send in flight.
    private static func answers(_ status: String) -> Bool {
        ["sent", "failed", "unauthorized", "rate_limited"].contains(status)
    }

    /// Before the burst's last tap sends (03/12/2026): how long to wait for a
    /// send still in flight to answer, then for the server's spacing (0: send now).
    func waitBeforeSend(now: Date = Date()) -> TimeInterval {
        lock.lock(); defer { lock.unlock() }
        let action = readActionLocked()
        if let flight = UsWidgetContract.instant(UsWidgetContract.string(action?["flightAt"])),
           flight <= now, now.timeIntervalSince(flight) < 12,
           UsWidgetContract.string(action?["status"]) == "counting" { return 0.25 }
        return UsWidgetModels.spacingLeft(action, now: now)
    }

    /// The answer to a burst's send (UsWidgetStore.java finishAction). If no
    /// newer burst started while it travelled, it becomes the action state.
    /// If one did, that burst stays and learns from it: a sent one sets
    /// sentAt (the next waits the server's spacing), a failed one hands its
    /// taps over. True when the answer became the state.
    @discardableResult
    func finishAction(status: String, actionId: String, taps: Int, now: Date = Date()) -> Bool {
        Self.burstLock.lock(); defer { Self.burstLock.unlock() }
        lock.lock(); defer { lock.unlock() }
        guard var current = readActionLocked(), UsWidgetContract.string(current["status"]) == "counting",
              UsWidgetContract.string(current["actionId"]) != actionId else {
            return writeActionLocked(status: status, actionId: actionId, reply: nil, taps: nil, tap: nil, now: now)
        }
        current["flightAt"] = ""
        if status == "sent" {
            current["sentAt"] = UsWidgetContract.format(now)
        } else if status != "unauthorized" {
            current["taps"] = min(UsWidgetModels.maxTaps, UsWidgetContract.taps(current["taps"]) + max(1, taps))
        }
        if let data = try? JSONSerialization.data(withJSONObject: current) { _ = write(file("think-action-v1.json"), data) }
        return false
    }

    /// sentAt on the current action: the server just saw a send, the next waits its spacing.
    func markSentAt(_ at: Date = Date()) {
        lock.lock(); defer { lock.unlock() }
        guard var action = readActionLocked() else { return }
        action["sentAt"] = UsWidgetContract.format(at)
        if let data = try? JSONSerialization.data(withJSONObject: action) { _ = write(file("think-action-v1.json"), data) }
    }

    // MARK: - Portraits and pictures prepared by the WebView (never a URL)

    static func validPortraitSlot(_ slot: String) -> Bool { portraitSlots.contains(slot) || avatarSlots.contains(slot) }

    private func portraitFile(_ slot: String) -> URL {
        mediaFile(slot == "pair" ? "noi-portrait.jpg" : "noi-portrait-\(slot).png")
    }

    private func portraitMetaFile(_ slot: String) -> URL {
        mediaFile(slot == "pair" ? "noi-portrait-meta.json" : "noi-portrait-\(slot)-meta.json")
    }

    @discardableResult
    func writePortrait(ownerHash: String, slot: String, bytes: Data?) -> Bool {
        guard Self.validPortraitSlot(slot), let bytes = bytes, Self.isImage(bytes), bytes.count >= 64,
              bytes.count <= (Self.avatarSlots.contains(slot) ? Self.maxAvatarBytes : Self.maxPhotoBytes) else { return false }
        lock.lock(); defer { lock.unlock() }
        let owner = ownerLocked()
        guard !owner.isEmpty, owner == ownerHash, write(portraitFile(slot), bytes),
              let meta = try? JSONSerialization.data(withJSONObject: ["ownerHash": owner]) else { return false }
        return write(portraitMetaFile(slot), meta)
    }

    func readPortrait(_ slot: String) -> Data? {
        guard Self.validPortraitSlot(slot) else { return nil }
        lock.lock(); defer { lock.unlock() }
        let owner = ownerLocked()
        guard !owner.isEmpty, let data = try? Data(contentsOf: portraitMetaFile(slot)),
              let meta = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              owner == (meta["ownerHash"] as? String) else { return nil }
        return try? Data(contentsOf: portraitFile(slot))
    }

    // MARK: - Foto & Noi: Oggi's photo of this hour and of the next two

    private func photoFile(_ key: String) -> URL { mediaFile("photo-\(key).jpg") }

    @discardableResult
    func writePhoto(ownerHash: String, key: String, bytes: Data?) -> Bool {
        guard UsWidgetContract.validMediaKey(key), let bytes = bytes, Self.isImage(bytes),
              bytes.count >= 64, bytes.count <= Self.maxPhotoBytes else { return false }
        lock.lock(); defer { lock.unlock() }
        let owner = ownerLocked()
        guard !owner.isEmpty, owner == ownerHash, write(photoFile(key), bytes) else { return false }
        var keys = [key]
        for other in photoKeysLocked() where other != key && keys.count < Self.maxPhotos + 1 { keys.append(other) }
        guard let meta = try? JSONSerialization.data(withJSONObject: ["ownerHash": owner, "keys": keys] as [String: Any]) else { return false }
        return write(mediaFile("photo-meta.json"), meta)
    }

    /// The cached photo bytes, only when they belong to this account.
    func readPhoto(_ key: String) -> Data? {
        lock.lock(); defer { lock.unlock() }
        guard photoKeysLocked().contains(key) else { return nil }
        return try? Data(contentsOf: photoFile(key))
    }

    func photoKey() -> String {
        lock.lock(); defer { lock.unlock() }
        return photoKeysLocked().first ?? ""
    }

    private func photoKeysLocked() -> [String] {
        let owner = ownerLocked()
        guard !owner.isEmpty, let data = try? Data(contentsOf: mediaFile("photo-meta.json")),
              let meta = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              owner == (meta["ownerHash"] as? String) else { return [] }
        return ((meta["keys"] as? [Any]) ?? []).compactMap { $0 as? String }.filter { UsWidgetContract.validMediaKey($0) }
    }

    /// Only the photos the snapshot names stay on the phone.
    private func prunePhotos(_ photo: [String: Any]) {
        var keep = Set<String>()
        if UsWidgetContract.string(photo["state"]) == "ready" {
            keep.insert(UsWidgetContract.string(photo["key"]))
            for item in (photo["next"] as? [Any]) ?? [] { keep.insert(UsWidgetContract.string(UsWidgetContract.object(item)["key"])) }
        }
        var kept: [String] = []
        for key in photoKeysLocked() {
            if keep.contains(key) { kept.append(key) } else { remove(photoFile(key)) }
        }
        if kept.isEmpty { remove(mediaFile("photo-meta.json")); return }
        if let meta = try? JSONSerialization.data(withJSONObject: ["ownerHash": ownerLocked(), "keys": kept] as [String: Any]) {
            _ = write(mediaFile("photo-meta.json"), meta)
        }
    }

    static func isImage(_ bytes: Data) -> Bool {
        guard bytes.count >= 12 else { return false }
        let b = [UInt8](bytes.prefix(12))
        let jpeg = b[0] == 0xFF && b[1] == 0xD8
        let png = b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
        let webp = b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && b[8] == 0x57 && b[9] == 0x45
        return jpeg || png || webp
    }

    // MARK: - Device id (not a secret: the server only ever sees its hash)

    func deviceId() -> String {
        lock.lock(); defer { lock.unlock() }
        let current = readText(file("device-id-v1.txt")).trimmingCharacters(in: .whitespacesAndNewlines)
        if let uuid = UUID(uuidString: current) { return uuid.uuidString.lowercased() }
        let created = UUID().uuidString.lowercased()
        return write(file("device-id-v1.txt"), Data(created.utf8)) ? created : ""
    }

    // MARK: - Files

    private func readText(_ url: URL) -> String {
        guard let data = try? Data(contentsOf: url) else { return "" }
        return String(data: data, encoding: .utf8) ?? ""
    }

    private func write(_ url: URL, _ data: Data) -> Bool {
        do {
            #if os(iOS)
            try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            #else
            try data.write(to: url, options: [.atomic])
            #endif
            return true
        } catch {
            return false
        }
    }

    private func remove(_ url: URL) {
        try? FileManager.default.removeItem(at: url)
    }
}
