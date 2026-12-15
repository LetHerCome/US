import SwiftUI
import UIKit
import WidgetKit

/// A person of US in a widget: their avatar, with the face of the moment.
///
/// «Ormai solamente avatar» (founder, 14/12/2026): the widgets never draw the
/// old shapes. US paints each person's avatar for this phone (avatar_me_<face>,
/// avatar_partner_<face> in the App Group, gli avatar of 11/12/2026) and that
/// picture is what is shown, with their hat and glasses on. Until it arrives,
/// and in the widget gallery of iOS, the app's starting avatar with the same
/// face (the extension's Avatars folder, the same files as Android's
/// us_widget_avatar_*). On the lock screen and in the tinted Home the avatar
/// turns grey: iOS paints those in one tint.
struct UsCharacterView: View {
    let person: UsWidgetModels.Person
    var face: String = "felice"
    var reaction: String = ""
    /// The width of the app's 108 units; the frame is a little larger for what sticks out.
    var size: CGFloat = 60
    /// The lock screen: one tint, the avatar in grey.
    var mono: Bool = false

    /// The app's viewBox with room for hats and hands: x -10..114, y -14..106.
    static let box = CGRect(x: -10, y: -14, width: 124, height: 120)

    @ViewBuilder
    var body: some View {
        let scale = size / 108
        Group {
            if let avatar = UsAvatar.image(person, face: UsCharacterShapes.avatarFace(face, reaction: reaction)) {
                UsAvatar.view(avatar, mono: mono)
            } else {
                // Never reached with the bundled pictures in place: a quiet dot in their colour, never a shape.
                Circle().fill(Color(argb: person.night)).padding(size * 0.2)
            }
        }
        .frame(width: Self.box.width * scale, height: Self.box.height * scale)
        .accessibilityHidden(true)
    }
}

/// The picture of a person for a face: their own avatar as US painted it for
/// this phone, else their calm one ("normale"), else the app's starting avatar.
enum UsAvatar {
    /// The app's starting avatars, <lui|lei>_<face>.webp. The gallery points it at the sources.
    static var startingFolder: URL? = Bundle.main.resourceURL?.appendingPathComponent("Avatars", isDirectory: true)

    static func image(_ person: UsWidgetModels.Person, face: String) -> UIImage? {
        if let store = UsWidgetStore.shared() {
            let data = store.readPortrait(UsWidgetStore.avatarSlot(me: person.me, face: face))
                ?? store.readPortrait(UsWidgetStore.avatarSlot(me: person.me, face: "normale"))
            if let own = UsArt.downsampled(data, maxPixels: 320) { return own }
        }
        return starting(person, face: face)
    }

    /// personaggi.js AVATAR_START: Lei for the square and the drop, Lui for the others (UsWidgetCharacter.starting on Android).
    static func starting(_ person: UsWidgetModels.Person, face: String) -> UIImage? {
        guard let folder = startingFolder else { return nil }
        let who = person.shape == "quadrato" || person.shape == "goccia" ? "lei" : "lui"
        for name in [face, "normale"] {
            let data = try? Data(contentsOf: folder.appendingPathComponent("\(who)_\(name).webp"))
            if let image = UsArt.downsampled(data, maxPixels: 320) { return image }
        }
        return nil
    }

    /// Fitted in the frame; grey in the tinted Home and on the lock screen rather than one flat tint.
    @ViewBuilder
    static func view(_ avatar: UIImage, mono: Bool = false) -> some View {
        let image = Image(uiImage: avatar).resizable()
        Group {
            if #available(iOS 18.0, *) {
                image.widgetAccentedRenderingMode(.desaturated)
            } else {
                image
            }
        }
        .aspectRatio(contentMode: .fit)
        .saturation(mono ? 0 : 1)
    }
}

/// You two, side by side, the second a little behind (Foto di Oggi, Come stai).
struct UsDuo: View {
    let me: UsWidgetModels.Person
    let them: UsWidgetModels.Person
    var myFace = "felice"
    var theirFace = "felice"
    var size: CGFloat = 40
    var mono = false

    var body: some View {
        HStack(alignment: .bottom, spacing: -size * 0.2) {
            UsCharacterView(person: me, face: myFace, size: size, mono: mono)
            UsCharacterView(person: them, face: theirFace, size: size * 0.92, mono: mono)
        }
    }
}
