// Host-side checks for the widget core shared by the plugin and the widget
// extension (compiled with swiftc on the macOS CI runner together with the
// Core/*.swift files; no simulator needed). Same cases as the Android JVM tests.
import Foundation

var failures = 0
func check(_ condition: Bool, _ label: String) {
    if condition { print("ok - \(label)") } else { failures += 1; print("not ok - \(label)") }
}

let owner = String(repeating: "a", count: 64)
let other = String(repeating: "b", count: 64)
let key1 = String(repeating: "1", count: 32)
let key2 = String(repeating: "2", count: 32)
let key3 = String(repeating: "3", count: 32)
func date(_ text: String) -> Date { UsWidgetContract.instant(text)! }
/// The widgets follow the phone's language: the expected text in the runner's language.
func tr(_ it: String, _ en: String) -> String { UsWidgetText.t(it, en) }

// MARK: Language (the app's rule, i18n.js)

check(UsWidgetText.isItalian(["it-IT", "en-US"]), "Italian first: Italian")
check(!UsWidgetText.isItalian(["en-US", "it-IT"]), "Italian second: English")
check(UsWidgetText.isItalian(["it"]) && UsWidgetText.isItalian(["it_CH"]), "any Italian region")
check(!UsWidgetText.isItalian(["fr-FR"]) && !UsWidgetText.isItalian(["iu-CA"]), "any other language: English")
check(UsWidgetText.isItalian([]), "no language: Italian, like the web")
check(UsWidgetText.t("ciao", "hi") == (UsWidgetText.italian ? "ciao" : "hi"), "one text per language")

// MARK: Contract

check(UsWidgetContract.normalize(nil) == nil, "nil payload refused")
check(UsWidgetContract.normalize(["schemaVersion": 3, "ownerHash": owner]) == nil, "unknown schema refused")
check(UsWidgetContract.normalize(["schemaVersion": 2, "ownerHash": "ABC"]) == nil, "bad owner refused")
let hostile: [String: Any] = [
    "schemaVersion": 2,
    "ownerHash": owner,
    "think": ["partnerName": "Bea\u{0007}\n  ", "lastReceivedAt": "2026-11-14T09:00:00+01:00", "todayCount": 5000] as [String: Any],
    "couple": ["names": ["Francesco", "Bea", "Terzo"], "startedOn": "2026-02-30", "distanceText": "12 km",
               "batteryLevel": 140, "batteryAt": "2026-11-14T08:00:00Z", "colors": ["me": "#FF7C96", "partner": "red"],
               "distanceNear": 1] as [String: Any],
    "photo": ["state": "ready", "key": key1, "hour": "2026-11-14T08:00:00Z", "label": "Lisbona",
              "next": [["key": key2], ["key": "https://evil"], ["key": key3], ["key": key1]]] as [String: Any],
    "daily": ["date": "2026-11-14", "state": "your_turn", "question": "Una domanda?"],
    "left": ["kind": "photo", "at": "2026-11-14T08:00:00Z", "text": "segreto"],
    "postit": ["state": "ready", "text": "cena", "color": "purple", "by": "me"],
    "status": ["me": ["status": "felice", "at": "2026-11-14T08:00:00Z", "until": "2026-11-14T20:00:00Z", "form": "x"]]
]
let clean = UsWidgetContract.normalize(hostile)!
let think = clean["think"] as! [String: Any]
let couple = clean["couple"] as! [String: Any]
let photo = clean["photo"] as! [String: Any]
check(think["partnerName"] as? String == "Bea", "control characters stripped and trimmed")
check(think["todayCount"] as? Int == 999, "count clamped")
check(think["lastReceivedAt"] as? String == "2026-11-14T08:00:00.000Z", "offset instant normalised to UTC")
check((couple["names"] as? [String]) == ["Francesco", "Bea"], "two names at most")
check(couple["startedOn"] as? String == "", "impossible date refused")
check(couple["batteryLevel"] as? Int == -1 && couple["batteryAt"] as? String == "", "battery out of range dropped")
check((couple["colors"] as? [String: String])?["me"] == "#ff7c96", "colour lowercased")
check((couple["colors"] as? [String: String])?["partner"] == "", "bad colour dropped")
check(couple["distanceNear"] as? Bool == false, "a number is not a boolean")
check(((photo["next"] as? [[String: Any]]) ?? []).count == 2, "two next photos at most, bad keys skipped")
check((clean["left"] as? [String: Any])?["text"] == nil, "Lasciato per te never keeps words")
check((clean["postit"] as? [String: Any])?["color"] as? String == "yellow", "unknown paper falls back to yellow")
check(((clean["status"] as? [String: Any])?["me"] as? [String: Any])?["form"] as? String == "", "unknown form dropped")
check(((clean["status"] as? [String: Any])?["partner"] as? [String: Any])?["status"] as? String == "", "missing partner status empty")
check(UsWidgetContract.normalize(["schemaVersion": 1, "ownerHash": owner, "modules": ["think": ["partnerName": "Bea"]]]).flatMap { ($0["think"] as? [String: Any])?["partnerName"] as? String } == "Bea", "v1 think still read")
check(UsWidgetContract.instantText(String(repeating: "9", count: 41)) == "", "overlong instant refused")
check(UsWidgetContract.text(String(repeating: "x", count: 50), 40).count == 40, "text cut")

// MARK: Endpoints

check(UsWidgetEndpoints.functionsBase("https://iiakdfsxpywdkxravqjh.supabase.co/functions/v1/") == UsWidgetEndpoints.production, "production accepted")
check(UsWidgetEndpoints.functionsBase("http://iiakdfsxpywdkxravqjh.supabase.co/functions/v1") == "", "http refused")
check(UsWidgetEndpoints.functionsBase("https://evil.supabase.co/functions/v1") == "", "other project refused")
check(UsWidgetEndpoints.functionsBase("https://iiakdfsxpywdkxravqjh.supabase.co.evil.com/functions/v1") == "", "look-alike host refused")
check(UsWidgetEndpoints.functionsBase("https://u:p@iiakdfsxpywdkxravqjh.supabase.co/functions/v1") == "", "user info refused")
check(UsWidgetEndpoints.functionsBase("https://iiakdfsxpywdkxravqjh.supabase.co:444/functions/v1") == "", "port refused")
check(UsWidgetEndpoints.functionsBase("https://iiakdfsxpywdkxravqjh.supabase.co/functions/v1?x=1") == "", "query refused")
check(UsWidgetEndpoints.thinkSend("") == UsWidgetEndpoints.production + "/widget-think-send", "old credential goes to production")

// MARK: Credential policy

let token = String(repeating: "T", count: 43)
check(UsWidgetCredentialPolicy.payload(ownerHash: owner, token: token, expiresAt: "", functionsUrl: "") != nil, "valid credential")
check(UsWidgetCredentialPolicy.payload(ownerHash: owner, token: "short", expiresAt: "", functionsUrl: "") == nil, "bad token refused")
check(UsWidgetCredentialPolicy.payload(ownerHash: owner, token: token, expiresAt: "", functionsUrl: "https://evil.example/functions/v1") == nil, "foreign address refused")
let now = date("2026-11-14T10:00:00Z")
let fresh = UsWidgetCredentialPolicy.payload(ownerHash: owner, token: token, expiresAt: "2027-02-14T10:00:00Z", functionsUrl: "")
let soon = UsWidgetCredentialPolicy.payload(ownerHash: owner, token: token, expiresAt: "2026-12-01T10:00:00Z", functionsUrl: "")
check(UsWidgetCredentialPolicy.status(fresh, ownerHash: owner, now: now) == "ready", "credential ready")
check(UsWidgetCredentialPolicy.status(soon, ownerHash: owner, now: now) == "renew", "expiring within 30 days renews")
check(UsWidgetCredentialPolicy.status(fresh, ownerHash: other, now: now) == "missing", "other account: missing")
check(UsWidgetCredentialPolicy.validGroup("KW79XL4LBZ.app.uscouple.shared"), "team keychain group")
check(!UsWidgetCredentialPolicy.validGroup(".app.uscouple.shared"), "unsigned build: no group")

// MARK: Models

check(UsWidgetModels.daysTogether("2026-04-21", now: date("2026-11-14T10:00:00Z")) == 207, "days together")
check(UsWidgetModels.daysTogether("2026-11-14", now: date("2026-11-13T23:30:00Z")) == 0, "Rome midnight already passed")
check(UsWidgetModels.daysTogether("2026-12-01", now: now) == -1, "future start unknown")
check(UsWidgetModels.daysUnit(1) == tr("giorno\ninsieme", "day\ntogether") && UsWidgetModels.daysUnit(2) == tr("giorni\ninsieme", "days\ntogether"), "unit")
check(UsWidgetModels.romeToday(date("2026-11-14T23:30:00Z")) == "2026-11-15", "Rome day, not UTC")
check(UsWidgetModels.nextRomeMidnight(date("2026-11-14T10:00:00Z")) == date("2026-11-14T23:00:30Z"), "next Rome midnight + 30 s")

let photoSnapshot = UsWidgetContract.normalize(["schemaVersion": 2, "ownerHash": owner,
    "photo": ["state": "ready", "key": key1, "hour": "2026-11-14T08:00:00Z", "next": [["key": key2], ["key": key3]]] as [String: Any]])
check(UsWidgetModels.photoSlot(photoSnapshot, now: date("2026-11-14T08:30:00Z")).key == key1, "this hour's photo")
check(UsWidgetModels.photoSlot(photoSnapshot, now: date("2026-11-14T09:10:00Z")).key == key2, "next hour's photo")
check(UsWidgetModels.photoSlot(photoSnapshot, now: date("2026-11-14T15:00:00Z")).key == key3, "the last one stays")
check(UsWidgetModels.photoSlot(photoSnapshot, now: date("2026-11-14T08:30:00Z")).nextChange == date("2026-11-14T09:00:00Z"), "changes on the hour")
check(UsWidgetModels.photoTimeline(photoSnapshot, now: date("2026-11-14T08:30:00Z")).count == 4, "now, two photo hours, midnight")

let thinkSnapshot = UsWidgetContract.normalize(["schemaVersion": 2, "ownerHash": owner,
    "think": ["partnerName": "Bea", "lastReceivedAt": "2026-11-14T09:50:00Z", "lastSentAt": "2026-11-14T09:00:00Z"]])
var t = UsWidgetModels.think(nil, action: nil, hasCredential: true, now: now)
check(!t.canSend && t.line == tr("Apri US per collegarlo", "Open US to connect it"), "no snapshot: open US")
t = UsWidgetModels.think(thinkSnapshot, action: nil, hasCredential: false, now: now)
check(!t.canSend, "no credential: open US")
t = UsWidgetModels.think(thinkSnapshot, action: nil, hasCredential: true, now: now)
check(t.canSend && t.unanswered && t.line == tr("Bea ti ha pensato", "Bea thought of you") && t.when == tr("10 min fa", "10 min ago"), "partner thought, unanswered")
let sending: [String: Any] = ["status": "sending", "at": "2026-11-14T09:59:59Z", "reply": true]
t = UsWidgetModels.think(thinkSnapshot, action: sending, hasCredential: true, now: now)
check(t.done && !t.busy && t.line == tr("Ricambiato", "Sent one back") && !t.unanswered, "sending: full heart at once, a tap is the next burst")
let sent: [String: Any] = ["status": "sent", "at": "2026-11-14T09:59:30Z", "sentAt": "2026-11-14T09:59:30Z"]
t = UsWidgetModels.think(thinkSnapshot, action: sent, hasCredential: true, now: now)
check(t.done && !t.busy && t.line == tr("Inviato", "Sent") && t.when == tr("adesso", "now"), "sent: full heart for a minute")
t = UsWidgetModels.think(thinkSnapshot, action: sent, hasCredential: true, now: date("2026-11-14T10:01:00Z"))
check(!t.done && !t.unanswered, "after a minute: empty heart, thought answered by the widget")
let failed: [String: Any] = ["status": "failed", "at": "2026-11-14T09:59:00Z", "actionId": "1b4e28ba-2fa1-11d2-883f-0016d3cca427"]
t = UsWidgetModels.think(thinkSnapshot, action: failed, hasCredential: true, now: now)
check(t.canSend && !t.done && t.line == tr("Non è partito, riprova", "Didn’t send, try again"), "failed: tap retries")
check(UsWidgetModels.actionId(previous: failed, now: now, make: { "new" }) == "1b4e28ba-2fa1-11d2-883f-0016d3cca427", "retry keeps the action id")
check(UsWidgetModels.actionId(previous: failed, now: date("2026-11-14T10:05:00Z"), make: { "new" }) == "new", "old failure: new id")
check(UsWidgetModels.actionId(previous: sent, now: now, make: { "new" }) == "new", "after a send: new id")
t = UsWidgetModels.think(thinkSnapshot, action: ["status": "unauthorized", "at": "2026-11-14T09:00:00Z"], hasCredential: true, now: now)
check(!t.canSend, "revoked credential: open US")

// Ti penso ×N dai widget (founder, 27/11/2026): taps in a row add up, one Ti penso leaves after the last.
let burstId = "1b4e28ba-2fa1-41d2-883f-0016d3cca427"
let counting: [String: Any] = ["status": "counting", "at": "2026-11-14T09:59:59.500Z", "actionId": burstId, "taps": 3]
t = UsWidgetModels.think(thinkSnapshot, action: counting, hasCredential: true, now: now)
check(t.counting && t.done && !t.busy && t.line == "×3" && t.when == tr("tocca ancora", "tap again"), "counting: «×3», one more tap adds one")
check(t.nextChange == date("2026-11-14T10:00:02Z"), "counting: redrawn after the burst (2 s since 03/12)")
t = UsWidgetModels.think(thinkSnapshot, action: ["status": "sent", "at": "2026-11-14T09:59:30Z", "sentAt": "2026-11-14T09:59:30Z", "taps": 3], hasCredential: true, now: now)
check(t.line == tr("Inviato ×3", "Sent ×3") && t.taps == 3, "sent: «Inviato ×3»")
t = UsWidgetModels.think(thinkSnapshot, action: counting, hasCredential: true, now: date("2026-11-14T10:02:00Z"))
check(!t.counting && t.line == tr("Non è partito, riprova", "Didn’t send, try again"), "a burst never sent asks to retry")
var tap = UsWidgetModels.tap(previous: counting, replyIfNew: false, now: now)
check(tap.actionId == burstId && tap.taps == 4 && !tap.full, "one more tap, the same burst")
tap = UsWidgetModels.tap(previous: ["status": "counting", "at": "2026-11-14T09:59:59Z", "actionId": burstId, "taps": 98], replyIfNew: false, now: now)
check(tap.taps == 99 && tap.full, "the 99th tap sends at once")
tap = UsWidgetModels.tap(previous: sent, replyIfNew: true, now: now, make: { "new" })
check(tap.actionId == "new" && tap.taps == 1 && tap.reply, "after a send: a new burst")
check(UsWidgetModels.actionId(previous: counting, now: now, make: { "new" }) == burstId, "an open burst keeps its id")
// Founder, 03/12/2026: «non mi fa cliccare più volte». A tap while a burst travels is the next burst.
let travelling: [String: Any] = ["status": "sending", "at": "2026-11-14T09:59:59Z", "actionId": burstId, "taps": 4]
tap = UsWidgetModels.tap(previous: travelling, replyIfNew: false, now: now, make: { "next" })
check(tap.actionId == "next" && tap.taps == 1, "a tap while sending: a new burst, never the one in flight")
check(UsWidgetModels.actionId(previous: travelling, now: date("2026-11-14T10:01:00Z"), make: { "new" }) == burstId, "an interrupted send keeps its id")
check(abs(UsWidgetModels.spacingLeft(["sentAt": "2026-11-14T09:59:59Z"], now: now) - 1.6) < 0.001, "the server's spacing after the last answer")
check(UsWidgetModels.spacingLeft(["sentAt": "2026-11-14T09:59:00Z"], now: now) == 0, "long after: no wait")
let manySnapshot = UsWidgetContract.normalize(["schemaVersion": 2, "ownerHash": owner,
    "think": ["partnerName": "Bea", "lastReceivedAt": "2026-11-14T09:50:00Z", "lastReceivedTaps": 5]])
t = UsWidgetModels.think(manySnapshot, action: nil, hasCredential: true, now: now)
check(t.unanswered && t.receivedTaps == 5 && t.line == tr("Bea ti ha pensato 5 volte", "Bea thought of you 5 times"), "theirs: «Bea ti ha pensato 5 volte»")
check(UsWidgetContract.taps(400) == 99 && UsWidgetContract.taps(0) == 1 && UsWidgetContract.taps("7") == 1 && UsWidgetContract.taps(true) == 1 && UsWidgetContract.taps(2.5) == 1 && UsWidgetContract.taps(nil) == 1, "taps: a whole number 1..99")
check((thinkSnapshot?["think"] as? [String: Any])?["lastReceivedTaps"] as? Int == 1, "an older app: 1 tap")

// Ti penso B (founder, 14/12/2026): their avatar is the widget, the name on a line of its own, the heart counts.
let quietSnapshot = UsWidgetContract.normalize(["schemaVersion": 2, "ownerHash": owner,
    "think": ["partnerName": "Massimiliano", "todayCount": 12, "todayDate": "2026-11-14"]])
var thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(quietSnapshot, action: nil, hasCredential: true, now: now), partner: "Massimiliano", theirStatus: "Felice · da 1 ora")
check(thinkB == UsWidgetModels.ThinkFace(over: tr("Pensa a", "Think of"), name: "Massimiliano", under: "Felice · da 1 ora", heart: "idle", count: 0), "idle: the name alone on its line, never shortened")
thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(thinkSnapshot, action: counting, hasCredential: true, now: now), partner: "Bea", theirStatus: "")
check(thinkB.heart == "count" && thinkB.count == 3 && thinkB.name == tr("Tocca ancora", "Tap again") && thinkB.under == tr("parte quando ti fermi", "it leaves when you stop"), "counting: the taps are on the heart")
thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(thinkSnapshot, action: ["status": "sent", "at": "2026-11-14T09:59:30Z", "sentAt": "2026-11-14T09:59:30Z", "taps": 10], hasCredential: true, now: now), partner: "Bea", theirStatus: "")
check(thinkB.heart == "sent" && thinkB.name == tr("Inviato ×10", "Sent ×10") && thinkB.under == tr("adesso", "now"), "sent: it says it left, and how many")
thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(thinkSnapshot, action: failed, hasCredential: true, now: now), partner: "Bea", theirStatus: "")
check(thinkB.heart == "retry" && thinkB.under == tr("tocca per riprovare", "tap to try again"), "failed: it says so")
thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(manySnapshot, action: nil, hasCredential: true, now: now), partner: "Bea", theirStatus: "Felice")
check(thinkB == UsWidgetModels.ThinkFace(over: tr("10 min fa", "10 min ago"), name: "Bea", under: tr("ti ha pensato 5 volte", "thought of you 5 times"), heart: "got", count: 0), "theirs: when, who, how many")
thinkB = UsWidgetModels.thinkFace(UsWidgetModels.think(nil, action: nil, hasCredential: true, now: now), partner: "", theirStatus: "")
check(thinkB.heart == "open" && thinkB.name == tr("Apri US", "Open US") && thinkB.under == tr("per collegarlo", "to connect it"), "not linked: open US")
check(UsWidgetModels.thinkCount(quietSnapshot, now: now) == 12 && UsWidgetModels.thinkCount(quietSnapshot, now: date("2026-11-15T10:00:00Z")) == 0 && UsWidgetModels.thinkCount(thinkSnapshot, now: now) == -1, "today's thoughts: the app's count, until the day turns")
check(UsWidgetModels.thinkToday(12) == tr("oggi 12 tra voi", "12 today between you"), "«oggi 12 tra voi»")

check(UsWidgetModels.bubbleAgo(date("2026-11-14T09:58:00Z"), now: now) == tr("proprio ora", "just now"), "just now")
check(UsWidgetModels.bubbleAgo(date("2026-11-14T08:30:00Z"), now: now) == tr("1 ora fa", "1 hour ago"), "an hour")
check(UsWidgetModels.bubbleAgo(date("2026-11-13T09:00:00Z"), now: now) == tr("ieri", "yesterday"), "yesterday")
check(UsWidgetModels.bubbleAgo(date("2026-11-06T10:00:00Z"), now: now) == "", "older than a week: nothing")
check(UsWidgetModels.bubbleNextChange(date("2026-11-14T09:50:00Z"), now: now) == date("2026-11-14T10:05:00Z"), "5-minute steps")

// MARK: Store (a temporary folder in place of the App Group)

let folder = FileManager.default.temporaryDirectory.appendingPathComponent("us-widget-check-\(UUID().uuidString)")
let store = UsWidgetStore(directory: folder)
let jpeg = Data([0xFF, 0xD8]) + Data(repeating: 7, count: 100)
check(!store.write(snapshot: ["schemaVersion": 2, "ownerHash": owner]), "no account: snapshot refused")
check(store.activateAccount(owner), "account activated")
check(store.write(snapshot: ["schemaVersion": 2, "ownerHash": owner, "photo": ["state": "ready", "key": key1, "next": [["key": key2]]] as [String: Any]]), "snapshot written")
check(!store.write(snapshot: ["schemaVersion": 2, "ownerHash": other]), "other account's snapshot refused")
check(store.writePhoto(ownerHash: owner, key: key1, bytes: jpeg) && store.writePhoto(ownerHash: owner, key: key2, bytes: jpeg), "photos written")
check(!store.writePhoto(ownerHash: owner, key: key3, bytes: Data(repeating: 1, count: 100)), "not an image: refused")
check(store.photoKey() == key2 && store.readPhoto(key1) == jpeg, "photo cache")
check(store.write(snapshot: ["schemaVersion": 2, "ownerHash": owner, "photo": ["state": "ready", "key": key2]]), "next snapshot")
check(store.readPhoto(key1) == nil && store.readPhoto(key2) == jpeg, "photos the snapshot no longer names are pruned")
check(store.writePortrait(ownerHash: owner, slot: "partner", bytes: jpeg) && store.readPortrait("partner") == jpeg, "portrait")
check(!store.writePortrait(ownerHash: owner, slot: "../../x", bytes: jpeg), "unknown slot refused")
// Gli avatar (11/12/2026): exactly twenty slots, small pictures only.
check(UsWidgetStore.avatarSlots.count == 20 && UsWidgetStore.avatarSlot(me: false, face: "dorme") == "avatar_partner_dorme", "the avatar slots")
check(store.writePortrait(ownerHash: owner, slot: "avatar_me_felice", bytes: jpeg) && store.readPortrait("avatar_me_felice") == jpeg, "avatar written")
check(["avatar_me_", "avatar_me_lavoro", "avatar_them_felice", "avatar_me_felice.png", "AVATAR_ME_FELICE"].allSatisfy { !store.writePortrait(ownerHash: owner, slot: $0, bytes: jpeg) }, "unknown avatar slots refused")
check(!store.writePortrait(ownerHash: owner, slot: "avatar_partner_normale", bytes: jpeg + Data(repeating: 7, count: UsWidgetStore.maxAvatarBytes)), "an avatar too big refused")
check(store.writeAction(status: "sending", actionId: "id", reply: true), "action written")
check(store.readAction()?["reply"] as? Bool == true, "reply kept")
check(store.writeAction(status: "sent", actionId: "id") && UsWidgetContract.bool(store.readAction()?["reply"]), "reply carried over")
// Ti penso ×N: only the burst's last tap claims the send, with every tap.
let firstTap = store.countTap(replyIfNew: false)
let secondTap = store.countTap(replyIfNew: false)
check(firstTap != nil && secondTap != nil && firstTap!.tap.actionId == secondTap!.tap.actionId && secondTap!.tap.taps == 2, "taps in a row: one burst")
check(store.claimBurst(actionId: firstTap!.tap.actionId, tapId: firstTap!.tapId) == nil, "an earlier tap does not send")
check(store.claimBurst(actionId: secondTap!.tap.actionId, tapId: secondTap!.tapId) == 2, "the last tap sends both")
check(store.claimBurst(actionId: secondTap!.tap.actionId, tapId: secondTap!.tapId) == nil && UsWidgetContract.string(store.readAction()?["status"]) == "sending", "claimed once")
check(store.writeAction(status: "sent", actionId: secondTap!.tap.actionId) && UsWidgetContract.taps(store.readAction()?["taps"]) == 2, "the sent burst keeps its taps")
// 03/12/2026: taps while a burst travels make the next burst; the answer does not overwrite it.
let thirdTap = store.countTap(replyIfNew: false)!
check(store.claimBurst(actionId: thirdTap.tap.actionId, tapId: thirdTap.tapId) == 1, "a burst of one leaves")
let fourthTap = store.countTap(replyIfNew: false)!
check(fourthTap.tap.actionId != thirdTap.tap.actionId, "tapped while it travels: the next burst")
check(store.waitBeforeSend() == 0.25, "the next burst waits for the answer")
check(!store.finishAction(status: "sent", actionId: thirdTap.tap.actionId, taps: 1), "the answer leaves the next burst in place")
check(UsWidgetContract.string(store.readAction()?["status"]) == "counting" && store.waitBeforeSend() > 2, "then it waits the server's spacing")
check(!store.finishAction(status: "failed", actionId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", taps: 3) && UsWidgetContract.taps(store.readAction()?["taps"]) == 4, "a failed burst hands its taps over")
check(store.finishAction(status: "sent", actionId: fourthTap.tap.actionId, taps: 4) && UsWidgetContract.string(store.readAction()?["status"]) == "sent", "its own answer becomes the state")
// Widget in tempo reale (03/12/2026): their Ti penso and the boards from a signal.
check(store.write(snapshot: ["schemaVersion": 2, "ownerHash": owner, "think": ["partnerName": "Bea"]]), "snapshot for the signals")
check(store.writePartnerThink(ownerHash: owner, at: "2026-12-03T02:00:00Z", taps: "5"), "their Ti penso")
check(UsWidgetContract.taps(UsWidgetContract.object(store.readSnapshot()?["think"])["lastReceivedTaps"]) == 5, "with its taps")
check(!store.writePartnerThink(ownerHash: owner, at: "2026-12-03T01:00:00Z", taps: "2"), "an older one changes nothing")
check(!store.writePartnerThink(ownerHash: other, at: "2026-12-03T03:00:00Z", taps: "2"), "another account's signal changes nothing")
check(store.writeBoard(ownerHash: owner, kind: "postit", answer: ["kind": "postit", "ready": true, "payload": ["state": "ready", "text": "ciao amore", "color": "pink", "by": "partner"]]), "their post-it")
check(UsWidgetContract.string(UsWidgetContract.object(store.readSnapshot()?["postit"])["text"]) == "ciao amore", "the post-it in the snapshot")
check(!store.writeBoard(ownerHash: owner, kind: "lavagna", answer: ["kind": "lavagna", "ready": true, "payload": ["state": "ready", "by": "partner"], "light": "bm90IGFuIGltYWdl", "dark": "bm90IGFuIGltYWdl"]), "a picture that is not one: nothing")
check(store.writeBoard(ownerHash: owner, kind: "lavagna", answer: ["kind": "lavagna", "ready": true, "payload": ["state": "empty"]]), "an empty board needs no picture")
check(UsWidgetEndpoints.boardRead("https://evil.example/functions/v1") == UsWidgetEndpoints.production + "/widget-board-read", "the board goes where Ti penso goes")
let device = store.deviceId()
check(UUID(uuidString: device) != nil && store.deviceId() == device, "stable device id")
check(store.activateAccount(other), "another account")
check(store.readSnapshot() == nil && store.readPhoto(key2) == nil && store.readPortrait("partner") == nil && store.readAction() == nil, "account change wipes everything")
check(store.readPortrait("avatar_me_felice") == nil, "account change wipes the avatars")
store.clearAll()
check(store.owner().isEmpty, "logout clears the owner")
try? FileManager.default.removeItem(at: folder)

check(UsWidgetShared.kind(fromWidgetKind: "us.widget.photo") == "photo", "WidgetKit kind maps back")
check(UsWidgetShared.kind(fromWidgetKind: "us.widget.days") == nil, "Giorni insieme is not ported")
check(UsWidgetShared.openURL("think").absoluteString == "us://widget/think", "links widgets.js reads")

// MARK: Widget del redesign (26/11/2026): the characters and the other seven widgets

for shape in UsCharacterShapes.shapes {
    for head in [""] + UsCharacterShapes.heads {
        for item in [""] + UsCharacterShapes.faces {
            for face in ["felice", "innamorato", "dorme", "giu", "stanco", "teso"] {
                for reaction in ["", "cuore", "festa", "saluta", "sera"] {
                    for mono in [false, true] {
                        let ops = UsCharacterShapes.draw(shape, color: 0xFFFF_7C96, face: face, reaction: reaction, head: head, faceItem: item, zz: 0xFFF7_EFE9, mono: mono)
                        if ops.count < (mono ? 4 : 6) { check(false, "\(shape) \(head) \(item) \(face) \(reaction): too few steps") }
                        for op in ops where op.text == nil {
                            let segments = UsCharacterShapes.parse(op.d)
                            if segments.isEmpty { check(false, "\(shape) \(head) \(item): empty path \(op.d)") }
                        }
                    }
                }
            }
        }
    }
}
check(true, "every shape, look, face and reaction draws and parses")
let ellipse = UsCharacterShapes.parse(UsCharacterShapes.ell(50, 60, 10, 5))
if case let .arc(cx, cy, rx, ry, _, sweep) = ellipse[1] {
    check(abs(cx - 50) < 0.01 && abs(cy - 60) < 0.01 && abs(rx - 10) < 0.01 && abs(ry - 5) < 0.01 && abs(abs(sweep) - 180) < 0.01, "an ellipse is two half arcs")
} else {
    check(false, "an ellipse is two half arcs")
}
check(UsCharacterShapes.parse("M10 20 h12 v22 h-12 q-4 -11 0 -22 Z")[4] == .quad(6, 31, 10, 20), "relative commands follow the current point")
check(UsCharacterShapes.edge(0xFFFF_7C96) == UsCharacterShapes.mix(0xFFFF_7C96, 0.42, 0xFF1A_1020), "the outline is the dark of the colour")
check(UsCharacterShapes.faceOf("nervoso") == "teso" && UsCharacterShapes.faceOf("festa") == "innamorato" && UsCharacterShapes.faceOf("") == "felice", "faces of Come stai")
check(UsCharacterShapes.shapeOr("", partnerRole: true) == "quadrato" && UsCharacterShapes.shapeOr("nuvola", partnerRole: false) == "nuvola", "the role's shape without a choice")
let monoOps = UsCharacterShapes.draw("palla", color: 0xFFFF_7C96, face: "felice", reaction: "", head: "corona", faceItem: "occhiali", zz: 0, mono: true)
check(monoOps.allSatisfy { [0, 0xFFFF_FFFF, 0xFF1C_1A1B].contains($0.fill) && [0, 0xFFFF_FFFF, 0xFF1C_1A1B].contains($0.stroke) }, "one tint: white and dark only")

let sampleNow = date("2026-11-26T15:00:00Z")
let redesign = UsWidgetContract.normalize([
    "schemaVersion": 2, "ownerHash": owner,
    "think": ["partnerName": "Bea"],
    "couple": ["names": [], "distanceText": "12 km", "distanceAt": "2026-11-26T14:50:00Z", "batteryLevel": 78, "batteryAt": "2026-11-26T14:50:00Z",
               "characters": ["me": ["shape": "nuvola", "head": "corona", "color": "#6F9BFF", "day": "#8faad6"],
                              "partner": ["shape": "<svg>", "face": "gala"]]] as [String: Any],
    "daily": ["date": "2026-11-26", "state": "your_turn", "question": "Una domanda?"],
    "left": ["kind": "photo", "at": "2026-11-26T14:50:00Z"],
    "memories": ["state": "ready", "date": "2025-11-26", "day": "2026-11-26", "label": "Un anno fa", "anniversary": true, "title": "Pescara", "count": 4, "stack": 2],
    "lavagna": ["state": "ready", "by": "partner", "at": "2026-11-26T14:00:00Z"],
    "postit": ["state": "ready", "text": "cena", "color": "pink", "by": "me", "more": 2, "second": ["text": "lucine", "color": "mauve", "by": "partner"]] as [String: Any],
    "status": ["partner": ["status": "innamorato", "form": "f", "at": "2026-11-26T13:00:00Z", "until": "2026-11-27T01:00:00Z"]]
])!
let me = UsWidgetModels.person(redesign, me: true)
let them = UsWidgetModels.person(redesign, me: false)
check(me.shape == "nuvola" && me.head == "corona" && me.night == 0xFF6F_9BFF && me.day == 0xFF8F_AAD6, "my character from the snapshot")
check(them.shape == "quadrato" && them.face == "gala" && them.night == 0xFFA9_8BFF, "an unknown shape is the role's, the colour lilla")
check(UsWidgetModels.daily(redesign, now: sampleNow) == UsWidgetModels.Daily(question: "Una domanda?", state: "your_turn"), "the question of today")
check(UsWidgetModels.daily(redesign, now: date("2026-11-27T10:00:00Z")).state == "stale", "a day later it asks for the new one")
check(UsWidgetModels.dailyStatus("your_turn", who: "Bea") == (tr("Bea ha risposto.", "Bea answered."), tr("Tocca a te", "Your turn")), "whose turn")
check(UsWidgetModels.dailyStatus("your_turn", who: "", named: false).plain == tr("Ha risposto.", "They answered."), "whose turn, without a name")
check(UsWidgetModels.dailyStatus("waiting", who: "Massimiliano") == (tr("Hai risposto.", "You answered."), tr("Aspettiamo Massimiliano", "Waiting for Massimiliano")), "waiting: the name on the second line")
check(UsWidgetModels.dailyButton("your_turn") == tr("Rispondi", "Answer"), "the daily button")
let coupleNow = UsWidgetModels.couple(redesign, now: sampleNow)
check(coupleNow.distanceText == "12 km" && coupleNow.distanceAgo == tr("aggiornato 10 min fa", "updated 10 min ago") && coupleNow.batteryLevel == 78 && !coupleNow.batteryOld, "distance and battery")
check(UsWidgetModels.couple(redesign, now: date("2026-11-27T16:00:00Z")).batteryLevel == -1, "a battery older than a day goes")
let statusNow = UsWidgetModels.statusPerson(redesign, me: false, now: sampleNow)
check(statusNow.shown && statusNow.line == tr("Innamorata · da 2 ore", "In love · for 2 hours"), "Come stai: \(statusNow.line)")
var rome = Calendar(identifier: .gregorian)
rome.timeZone = UsWidgetModels.rome
check(UsWidgetModels.face(redesign, me: false, now: sampleNow, calendar: rome).face == "innamorato", "the face of Come stai")
check(UsWidgetModels.face(redesign, me: false, now: date("2026-11-26T22:30:00Z"), calendar: rome).face == "dorme", "asleep after 22")
// Gli avatar (11/12/2026): the reaction first, then Come stai; nothing said or busy: the calm face.
check(UsWidgetModels.face(nil, me: true, now: sampleNow, calendar: rome).face == "", "nothing said: no face")
check(UsCharacterShapes.faceOf("") == "felice", "nothing said: the shape still smiles")
let avatarCases: [(String, String, String)] = [
    ("lavoro", "cuore", "innamorato"), ("", "festa", "festa"), ("giu", "saluta", "felice"), ("", "coccola", "felice"),
    ("felice", "sera", "dorme"), ("malato", "sera", "malato"), ("dorme", "", "dorme"), ("malato", "", "malato"),
    ("giu", "", "giu"), ("stanco", "", "stanco"), ("nervoso", "", "teso"), ("innamorato", "", "innamorato"),
    ("festa", "", "festa"), ("occhiolino", "", "occhiolino"), ("felice", "", "felice"), ("", "", "normale"),
    ("lavoro", "", "normale"), ("studio", "", "normale"), ("palestra", "", "normale"), ("viaggio", "", "normale"), ("tavola", "", "normale")
]
for (face, reaction, expected) in avatarCases {
    check(UsCharacterShapes.avatarFace(face, reaction: reaction) == expected, "avatar face \(face) \(reaction)")
}
// Come stai che conta (27/11/2026, D8): the things in their hands or on their head; never asleep when not well.
let plainOps = UsCharacterShapes.draw("palla", color: 0xFFFF_7C96, face: "felice", reaction: "", head: "", faceItem: "", zz: 0).count
for status in ["lavoro", "studio", "palestra", "viaggio", "tavola", "malato"] {
    if UsCharacterShapes.thingOf(status).isEmpty { check(false, "\(status) holds nothing") }
    for shape in UsCharacterShapes.shapes {
        for mono in [false, true] {
            let ops = UsCharacterShapes.draw(shape, color: 0xFFFF_7C96, face: status, reaction: "", head: "corona", faceItem: "", zz: 0, mono: mono)
            for op in ops where op.text == nil {
                if UsCharacterShapes.parse(op.d).isEmpty { check(false, "\(status) \(shape): empty path \(op.d)") }
                if let clip = op.clip, UsCharacterShapes.parse(clip).isEmpty { check(false, "\(status) \(shape): empty clip") }
            }
        }
    }
    if UsCharacterShapes.draw("palla", color: 0xFFFF_7C96, face: status, reaction: "", head: "", faceItem: "", zz: 0).count <= plainOps { check(false, "\(status): no thing drawn") }
}
check(true, "Come stai: the six things draw and parse on every shape")
check(UsCharacterShapes.thingOf("lavoro") == "valigetta" && UsCharacterShapes.thingOf("malato") == "termometro" && UsCharacterShapes.thingOf("felice").isEmpty, "the things of Come stai")
check(UsCharacterShapes.faceOf("teso") == "teso" && UsCharacterShapes.faceOf("lavoro") == "felice", "a face name stays itself, a state gives its face")
let sickNight = UsCharacterShapes.draw("palla", color: 0xFFFF_7C96, face: "malato", reaction: "sera", head: "", faceItem: "", zz: 0xFFF7_EFE9)
check(!sickNight.contains { $0.text == "z" } && sickNight.contains { $0.stroke == 0xFFE8_484A }, "not feeling well never sleeps at night")
check(UsCharacterShapes.draw("palla", color: 0xFFFF_7C96, face: "lavoro", reaction: "sera", head: "", faceItem: "", zz: 0xFFF7_EFE9).contains { $0.text == "z" }, "the others sleep, without their thing")
var sick = redesign
var sickStatus = UsWidgetContract.object(sick["status"])
sickStatus["partner"] = ["status": "malato", "form": "", "at": "2026-11-26T13:00:00Z", "until": "2026-11-27T01:00:00Z"]
sick["status"] = sickStatus
check(UsWidgetModels.face(sick, me: false, now: date("2026-11-26T22:30:00Z"), calendar: rome).face == "malato", "the widget keeps the thermometer at night")
check(UsWidgetModels.face(sick, me: false, now: sampleNow, calendar: rome).face == "malato", "the widget draws their state")
check((UsWidgetContract.statusPerson(["status": "<b>", "form": "x", "at": "ieri", "until": "domani"])["status"] as? String) == "", "a hostile status signal shows nothing")
check(UsWidgetModels.message(redesign, now: sampleNow).text == tr("Ti ha lasciato una foto", "Left you a photo") && UsWidgetModels.message(redesign, now: sampleNow).hint == tr("la scopri solo dentro US", "you’ll only see it inside US"), "Lasciato per te, never what")
let memoriesNow = UsWidgetModels.memories(redesign, now: sampleNow)
check(memoriesNow.pill == "Un anno fa" && memoriesNow.title == "Pescara" && memoriesNow.line == tr("26 novembre · 4 foto", "26 November · 4 photos"), "Ricordi: \(memoriesNow.line)")
check(UsWidgetModels.memories(redesign, now: date("2026-11-27T10:00:00Z")).pill.isEmpty, "«Un anno fa» only on the day")
check(UsWidgetModels.lavagna(redesign, now: sampleNow).line == tr("Bea · 1 ora fa", "Bea · 1 hour ago"), "the board: who and when")
check(UsWidgetModels.lavagna(redesign, now: sampleNow).who == "Bea" && UsWidgetModels.lavagna(redesign, now: sampleNow).when == tr("1 ora fa", "1 hour ago"), "the board: the two halves for the chip")
let notes = UsWidgetModels.postit(redesign)
check(notes.written && notes.first.text == "cena" && notes.second == UsWidgetModels.Note(text: "lucine", color: "yellow", by: "partner"), "the last two post-its")
check(UsWidgetModels.postit(nil).first.text == tr("Apri US per collegarlo", "Open US to connect it"), "a post-it before US")

if failures > 0 {
    print("\(failures) check(s) failed")
    exit(1)
}
print("all widget core checks passed")
