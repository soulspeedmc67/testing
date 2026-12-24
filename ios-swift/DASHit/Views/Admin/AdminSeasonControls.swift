import SwiftUI
import FirebaseAuth
import FirebaseFirestore

struct AdminSeasonControls: View {
    @State private var theme = Season.classic
    @State private var icon = "Follow"
    @State private var hasSchedule = false
    @State private var loaded = false
    @State private var saving = false
    @State private var message = ""
    @State private var confirm = false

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
                    Button(saving ? "Saving…" : "Publish appearance") { confirm = true }
                        .confirmationDialog("Publish to the storefront and updated apps?", isPresented: $confirm, titleVisibility: .visible) {
                            Button(hasSchedule ? "Publish and clear schedule" : "Publish now") {
                                Task { await publish() }
                            }
                            Button("Cancel", role: .cancel) {}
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
                Text("Customers can apply the selected icon from their profile. Publishing now replaces any scheduled theme.")
            }
            .disabled(saving)
            .task(id: user.uid) { await load() }
        }
    }

    @MainActor private func load() async {
        message = ""
        loaded = false
        do {
            let doc = try await Firestore.firestore().collection("config").document("season").getDocument(source: .server)
            let data = doc.data() ?? [:]
            theme = Season(rawValue: data["active"] as? String ?? "") ?? .classic
            icon = data["icon"] as? String ?? "Follow"
            hasSchedule = data["scheduled"] != nil
            loaded = true
        } catch { message = "Couldn’t load the current appearance." }
    }

    @MainActor private func publish() async {
        guard let user = Auth.auth().currentUser, AdminAccess.ownsShop(user), !saving else { return }
        saving = true
        defer { saving = false }
        let db = Firestore.firestore()
        let batch = db.batch()
        var fields: [String: Any] = ["active": theme.rawValue, "icon": icon, "updatedAt": FieldValue.serverTimestamp()]
        batch.setData(fields, forDocument: db.collection("config").document("season"))
        fields["uid"] = user.uid
        fields["action"] = "season"
        batch.setData(fields, forDocument: db.collection("adminEvents").document())
        do {
            try await batch.commit()
            hasSchedule = false
            message = "Published " + theme.rawValue + " with the " + (icon == "Follow" ? theme.rawValue : icon) + " icon."
        } catch { message = "Couldn’t publish. Check your connection and owner access." }
    }
}
