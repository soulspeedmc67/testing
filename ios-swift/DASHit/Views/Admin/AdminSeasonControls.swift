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
            SeasonalAnnouncementEditor().id(user.uid)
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

private struct SeasonalAnnouncementEditor: View {
    @State private var holiday = "Christmas"
    @State private var titles: [String: String] = [:]
    @State private var headings: [String: String] = [:]
    @State private var messages: [String: String] = [:]
    @State private var visible: [String: Bool] = [:]
    @State private var ready = false
    @State private var saving = false
    @State private var status = ""
    private let holidays = ["Christmas", "Eid"]
    private var ref: DocumentReference { Firestore.firestore().collection("config").document("seasonAnnouncements") }

    private var isVisibleBinding: Binding<Bool> {
        Binding(
            get: { visible[holiday, default: true] },
            set: { visible[holiday] = $0 }
        )
    }

    private var titleBinding: Binding<String> {
        Binding(
            get: { titles[holiday, default: ""] },
            set: { titles[holiday] = $0 }
        )
    }

    private var headingBinding: Binding<String> {
        Binding(
            get: { headings[holiday, default: ""] },
            set: { headings[holiday] = $0 }
        )
    }

    private var messageBinding: Binding<String> {
        Binding(
            get: { messages[holiday, default: ""] },
            set: { messages[holiday] = $0 }
        )
    }

    var body: some View {
        let defaultTitle = holiday == "Christmas" ? "Merry Christmas" : "Eid Mubarak"
        Section {
            if ready {
                Picker("Holiday", selection: $holiday) {
                    ForEach(holidays, id: \.self) { Text($0).tag($0) }
                }.pickerStyle(.segmented)
                Toggle("Show announcement", isOn: isVisibleBinding)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Top line (gold greeting)").font(.caption).foregroundStyle(.secondary)
                    TextField(defaultTitle, text: titleBinding, axis: .vertical)
                        .lineLimit(1...4)
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text("Heading (bold middle line)").font(.caption).foregroundStyle(.secondary)
                    TextField("Groceries at your door in minutes", text: headingBinding, axis: .vertical)
                        .lineLimit(1...4)
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text("Subheading (bottom line)").font(.caption).foregroundStyle(.secondary)
                    TextField("Lowest delivery charge from {amount}", text: messageBinding, axis: .vertical)
                        .lineLimit(2...6)
                }
                Button(saving ? "Saving…" : "Save " + holiday + " announcement") {
                    Task { await save() }
                }
            } else if status.isEmpty { ProgressView() }
            else { Button("Retry") { Task { await load() } } }
            if !status.isEmpty { Text(status).font(.footnote) }
        } header: { Text("Seasonal announcement") }
        footer: { Text("All three boxes match the banner from top to bottom. Leave any box blank for its default text. No character limit. Use {amount} for the current delivery threshold. Hiding the box keeps your text and leaves fees unchanged.") }
        .disabled(saving)
        .onChange(of: holiday) { status = "" }
        .task { await load() }
    }

    @MainActor private func load() async {
        status = ""
        do {
            let snapshot = try await ref.getDocument(source: .server)
            let data = snapshot.data() ?? [:]
            for name in holidays {
                titles[name] = data[name + "Title"] as? String ?? ""
                headings[name] = data[name + "Heading"] as? String ?? ""
                messages[name] = data[name] as? String ?? ""
                visible[name] = data[name + "Hidden"] as? Bool != true
            }
            ready = true
        } catch { status = "Couldn’t load announcements." }
    }

    @MainActor private func save() async {
        guard !saving, let user = Auth.auth().currentUser, AdminAccess.ownsShop(user) else { return }
        saving = true
        defer { saving = false }
        do {
            let fields: [String: Any] = [
                holiday: messages[holiday, default: ""].trimmingCharacters(in: .whitespacesAndNewlines),
                holiday + "Title": titles[holiday, default: ""].trimmingCharacters(in: .whitespacesAndNewlines),
                holiday + "Heading": headings[holiday, default: ""].trimmingCharacters(in: .whitespacesAndNewlines),
                holiday + "Hidden": !visible[holiday, default: true]
            ]
            try await ref.setData(fields, merge: true)
            status = holiday + " announcement saved."
        } catch { status = "Couldn’t save. Check your connection and owner access." }
    }
}
