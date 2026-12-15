import Foundation
import UIKit
import EventKit
import Capacitor

/// Noi, gli impegni dal calendario del telefono (founder, 07/12/2026,
/// opzione A) on iOS. US only reads: EventKit full access (iOS 17+, with the
/// older request below that), never a write. The web layer asks after its own
/// sheet («Porta i tuoi impegni in Noi»), lists the calendars so the user
/// picks them, and reads the next days of the chosen ones. Only the event
/// id, the title, start, end, all day and the calendar id leave this class:
/// never place, attendees, notes or URL. At most 500, a span of 62 days.
@objc(UsPhoneCalendarPlugin)
public class UsPhoneCalendarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "UsPhoneCalendarPlugin"
    public let jsName = "UsPhoneCalendar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listCalendars", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "events", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openEvent", returnType: CAPPluginReturnPromise)
    ]

    private static let maxEvents = 500
    private static let maxSpan: TimeInterval = 62 * 24 * 60 * 60
    private let store = EKEventStore()

    /// "granted", "denied" or "prompt". Write-only access is not enough to read.
    private func access() -> String {
        let status = EKEventStore.authorizationStatus(for: .event)
        if #available(iOS 17.0, *) {
            switch status {
            case .fullAccess: return "granted"
            case .notDetermined: return "prompt"
            default: return "denied"
            }
        }
        switch status {
        case .notDetermined: return "prompt"
        case .denied, .restricted: return "denied"
        default: return status.rawValue == 3 ? "granted" : "denied"
        }
    }

    private static func hex(_ color: CGColor?) -> String {
        guard let color = color, let rgb = color.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil),
              let parts = rgb.components, parts.count >= 3 else { return "" }
        let value = { (c: CGFloat) in Int((max(0, min(1, c)) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", value(parts[0]), value(parts[1]), value(parts[2]))
    }

    private static func sourceType(_ type: EKSourceType?) -> String {
        switch type {
        case .some(.local): return "local"
        case .some(.exchange): return "exchange"
        case .some(.calDAV): return "caldav"
        case .some(.subscribed): return "subscribed"
        case .some(.birthdays): return "birthdays"
        default: return ""
        }
    }

    private static let dayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["access": access()])
    }

    @objc func requestAccess(_ call: CAPPluginCall) {
        if access() == "granted" {
            call.resolve(["access": "granted"])
            return
        }
        let done: (Bool, Error?) -> Void = { [weak self] _, _ in
            DispatchQueue.main.async { call.resolve(["access": self?.access() ?? "denied"]) }
        }
        if #available(iOS 17.0, *) {
            store.requestFullAccessToEvents(completion: done)
        } else {
            store.requestAccess(to: .event, completion: done)
        }
    }

    @objc func listCalendars(_ call: CAPPluginCall) {
        guard access() == "granted" else {
            call.reject("Calendar access not granted", "not_granted")
            return
        }
        let primary = store.defaultCalendarForNewEvents?.calendarIdentifier
        let calendars = store.calendars(for: .event).map { calendar -> [String: Any] in
            [
                "id": calendar.calendarIdentifier,
                "name": calendar.title,
                "accountName": calendar.source?.title ?? "",
                "accountType": UsPhoneCalendarPlugin.sourceType(calendar.source?.sourceType),
                "color": UsPhoneCalendarPlugin.hex(calendar.cgColor),
                "primary": calendar.calendarIdentifier == primary
            ]
        }
        call.resolve(["calendars": calendars])
    }

    @objc func events(_ call: CAPPluginCall) {
        guard access() == "granted" else {
            call.reject("Calendar access not granted", "not_granted")
            return
        }
        guard let fromMs = call.getDouble("from"), let toMs = call.getDouble("to") else {
            call.reject("from and to are required", "invalid_range")
            return
        }
        let from = Date(timeIntervalSince1970: fromMs / 1000)
        let to = Date(timeIntervalSince1970: toMs / 1000)
        guard to > from, to.timeIntervalSince(from) <= UsPhoneCalendarPlugin.maxSpan else {
            call.reject("Range too long", "invalid_range")
            return
        }
        let wanted = Set((call.getArray("calendarIds") ?? []).compactMap { $0 as? String }.prefix(100))
        let calendars = store.calendars(for: .event).filter { wanted.contains($0.calendarIdentifier) }
        guard !calendars.isEmpty else {
            call.resolve(["events": [] as [Any]])
            return
        }
        let predicate = store.predicateForEvents(withStart: from, end: to, calendars: calendars)
        let found = store.events(matching: predicate)
            .filter { $0.status != .canceled }
            .sorted { $0.startDate < $1.startDate }
            .prefix(UsPhoneCalendarPlugin.maxEvents)
        let formatter = UsPhoneCalendarPlugin.dayFormatter
        formatter.timeZone = TimeZone.current
        let events = found.map { event -> [String: Any] in
            let start = event.startDate ?? from
            let end = max(start, event.endDate ?? start)
            let startMs = Int64((start.timeIntervalSince1970 * 1000).rounded())
            // A repeating event has one id for every time: the start tells them apart.
            var item: [String: Any] = [
                "id": "\(event.eventIdentifier ?? event.calendarItemIdentifier):\(startMs)",
                "calendarId": event.calendar?.calendarIdentifier ?? "",
                "title": event.title ?? "",
                "allDay": event.isAllDay
            ]
            if event.isAllDay {
                item["startDate"] = formatter.string(from: start)
                item["endDate"] = formatter.string(from: end)
            } else {
                item["start"] = startMs
                item["end"] = Int64((end.timeIntervalSince1970 * 1000).rounded())
            }
            return item
        }
        call.resolve(["events": Array(events)])
    }

    /// iOS cannot open one event from outside: the Calendar app opens on its day.
    @objc func openEvent(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        guard let last = id.split(separator: ":").last, let startMs = Double(last),
              let url = URL(string: "calshow:\(Int(startMs / 1000 - Date.timeIntervalBetween1970AndReferenceDate))") else {
            call.resolve(["opened": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { opened in call.resolve(["opened": opened]) }
        }
    }
}
