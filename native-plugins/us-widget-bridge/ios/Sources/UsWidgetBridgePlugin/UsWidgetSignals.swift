import Foundation
import WidgetKit

/// Widget signals on iPhone (founder, 27/11/2026: «fai fix per ios»). When the other person changes
/// colour, shape or outfit, or leaves the couple, while US is closed, the server sends an APNs
/// background push (native-push-transport.mjs apnsSignalRequest):
/// `{ aps: { content-available: 1 }, us: { v: 3, owner, widget: { s: "look" | "clear", ... } } }`.
/// AppDelegate hands it here. Only for the account whose widgets these are (owner hash), never a
/// banner, nothing but the look in the packet: no name, photo or text.
///
///  - "look": shape, head, face and two colours, validated by UsWidgetContract.character and
///    written as the partner's character in this account's snapshot;
///  - "status" (Come stai che conta, 27/11/2026, D13): their Come stai, one of the twelve keys,
///    the words' form and the server's two instants, validated by UsWidgetContract.statusPerson;
///  - "clear": the same cleanup as logout (credential, snapshot, photos, portraits);
///  - "think" (widget in tempo reale, 03/12/2026): their last Ti penso, its instant and taps;
///  - "board": the couple's lavagna or post-its changed. Nothing of them is in the packet:
///    pullBoard fetches them from widget-board-read with the Ti penso credential.
///
/// iOS delivers background pushes when it decides, and never to an app the person closed by hand:
/// the open app still follows over Realtime and when it comes back to the foreground.
public enum UsWidgetSignals {
    static let version = 3

    /// True when the widgets changed and were redrawn.
    @discardableResult
    public static func apply(_ userInfo: [AnyHashable: Any]) -> Bool {
        guard let us = userInfo["us"] as? [String: Any],
              (us["v"] as? NSNumber)?.intValue == version,
              let owner = us["owner"] as? String, UsWidgetContract.validOwner(owner),
              let widget = us["widget"] as? [String: Any],
              let store = UsWidgetStore.shared(), store.owner() == owner else { return false }
        let changed: Bool
        switch widget["s"] as? String {
        case "clear":
            UsWidgetCredentials().clear()
            store.clearAll()
            changed = true
        case "look":
            changed = store.writePartnerLook(ownerHash: owner, look: widget)
        case "status":
            changed = store.writePartnerStatus(ownerHash: owner, status: widget)
        case "think":
            changed = store.writePartnerThink(ownerHash: owner, at: widget["at"] as? String ?? "", taps: widget["n"] as? String ?? "1")
        default:
            return false
        }
        if changed { WidgetCenter.shared.reloadAllTimelines() }
        return changed
    }

    /// The "board" signal: handled by pullBoard (network), not apply.
    public static func isBoard(_ userInfo: [AnyHashable: Any]) -> Bool {
        ((userInfo["us"] as? [String: Any])?["widget"] as? [String: Any])?["s"] as? String == "board"
    }

    /// Fetches the couple's lavagna or post-its for this account's widgets and redraws them. Runs in
    /// the background push's time (two requests of at most 10 s); the owner is checked again before
    /// writing, so a logout in between wins.
    public static func pullBoard(_ userInfo: [AnyHashable: Any]) async -> Bool {
        guard let us = userInfo["us"] as? [String: Any],
              (us["v"] as? NSNumber)?.intValue == version,
              let owner = us["owner"] as? String, UsWidgetContract.validOwner(owner),
              let widget = us["widget"] as? [String: Any], widget["s"] as? String == "board",
              let kind = widget["kind"] as? String, ["lavagna", "postit"].contains(kind),
              let store = UsWidgetStore.shared(), store.owner() == owner else { return false }
        let credentials = UsWidgetCredentials()
        let token = credentials.readToken(owner)
        guard !token.isEmpty, let url = URL(string: UsWidgetEndpoints.boardRead(credentials.functionsBase(owner))),
              let body = try? JSONSerialization.data(withJSONObject: ["kind": kind]) else { return false }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpMethod = "POST"
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(token, forHTTPHeaderField: "X-US-Widget-Token")
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 10
        configuration.timeoutIntervalForResource = 20
        let session = URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        guard let result = try? await session.data(for: request) else { return false }
        let (data, response) = result
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard store.owner() == owner else { return false }
        if status == 401 || status == 403 {
            credentials.clear()
            return false
        }
        guard (200..<300).contains(status), data.count <= 1_200_000,
              let answer = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              store.writeBoard(ownerHash: owner, kind: kind, answer: answer) else { return false }
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }

    /// The token may only reach the address it was checked against.
    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }
}
