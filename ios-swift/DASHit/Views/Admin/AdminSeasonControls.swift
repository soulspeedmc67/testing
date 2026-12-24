import SwiftUI
import UIKit
import FirebaseAuth
import FirebaseFirestore

struct AdminSeasonControls: View {
    @State private var theme = Season.classic
    @State private var icon = "Follow"
    @State private var loaded = false
    @State private var message = ""

    var body: some View {
        if let user = Auth.auth().currentUser, AdminAccess.ownsShop(user) {
            Section {
                if loaded {
                    Picker("Storefront theme", selection: $theme) {
                        ForEach(Season.allCases, id: \.rawValue) { value in
                            Label(value.rawValue, systemImage: value.symbol).tag(value)
                        }
                    }
                    HStack {
                        Image("Preview" + (icon == "Follow" ? theme.rawValue : icon))
                            .resizable().frame(width: 44, height: 44)
                            .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
                        Picker("App icon", selection: $icon) {
                            Text("Match theme").tag("Follow")
                            ForEach(Season.allCases, id: \.rawValue) { value in
                                Text(value.rawValue).tag(value.rawValue)
                            }
                        }
                    }
                    Button("Copy TestFlight preview") {
                        UIPasteboard.general.string = ["DASHitPreview", theme.rawValue, icon].joined(separator: "|")
                        message = "Copied. Open Profile in the customer app and tap Paste."
                    }
                } else if message.isEmpty {
                    ProgressView()
                } else {
                    Button("Retry") { Task { await load() } }
                }
                if !message.isEmpty { Text(message).font(.footnote) }
            } header: {
                Text("Seasonal appearance")
            } footer: {
                Text("Only previews on your device. The live store and its schedule stay unchanged.")
            }
            .task(id: user.uid) { await load() }
        }
    }

    @MainActor private func load() async {
        message = ""
        loaded = false
        do {
            let doc = try await Firestore.firestore().collection("config").document("season").getDocument()
            let data = doc.data() ?? [:]
            theme = Season(rawValue: data["active"] as? String ?? "") ?? .classic
            icon = data["icon"] as? String ?? "Follow"
            loaded = true
        } catch { message = "Couldn’t load the current appearance." }
    }

}
