import SwiftUI
import FirebaseAuth

/// "Team": other people who can open the admin, and which sections each may
/// use (public/api/staff/team.php). Ticking a section lets them open it and
/// change things there; the database rules and the server refuse the rest.
/// Only a full admin sees this page. Same as the website's TeamView.jsx.
struct AdminTeamView: View {
    @State private var members: [Member]?
    @State private var isLoading = false
    @State private var error: String?
    @State private var note: String?
    @State private var editing: Draft?
    @State private var removing: Member?

    private static let endpoint = URL(string: "https://dashit.co.in/api/staff/team.php")!

    struct Member: Decodable, Identifiable, Hashable {
        var id: String { uid }
        let uid: String
        let name: String
        let email: String
        let full: Bool
        let owner: Bool?
        let permissions: [String]
        let active: Bool
    }

    /// The add / change form.
    struct Draft: Identifiable {
        var id: String { uid.isEmpty ? "new" : uid }
        var uid = ""
        var name = ""
        var email = ""
        var password = ""
        var full = false
        var permissions: Set<String> = ["orders"]
        var isNew: Bool { uid.isEmpty }
    }

    private struct Reply: Decodable {
        let members: [Member]?
        let existingAccount: Bool?
        let error: String?
    }

    private var myUid: String { Auth.auth().currentUser?.uid ?? "" }

    var body: some View {
        List {
            Section {
                Button {
                    editing = Draft()
                } label: {
                    Label("Add a person", systemImage: "person.crop.circle.badge.plus")
                        .font(.system(size: 16, weight: .semibold))
                }
            } footer: {
                Text("They sign in to this admin (iPhone or website) with the email and password you give them, and see only what you tick.")
            }

            if let note {
                Section { Label(note, systemImage: "checkmark.circle.fill").foregroundColor(.green) }
            }
            if let error {
                Section { Text(error).foregroundColor(.red) }
            }

            if let members {
                Section {
                    ForEach(members) { member in
                        if member.owner == true || member.uid == myUid {
                            row(member)
                        } else {
                            // Their own page: a switch for each section, saved as it's flipped.
                            NavigationLink {
                                AdminTeamMemberPage(member: member) { await load() }
                            } label: {
                                row(member)
                            }
                        }
                    }
                } header: {
                    Text(members.isEmpty ? "Nobody else yet" : "People")
                } footer: {
                    if !members.isEmpty {
                        Text("Tap a person to change what they can use, switch them off or remove them.")
                    }
                }
            } else if isLoading {
                Section { ProgressView().frame(maxWidth: .infinity) }
            }
        }
        .listStyle(.insetGrouped)
        .refreshable { await load() }
        .task { if members == nil { await load() } }
        .sheet(item: $editing) { draft in
            AdminTeamForm(draft: draft) { saved in
                editing = nil
                note = saved
                Task { await load() }
            }
        }
        .confirmationDialog(
            "Remove \(removing?.name ?? "")?",
            isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
            titleVisibility: .visible,
            presenting: removing
        ) { member in
            Button("Remove", role: .destructive) { Task { await remove(member) } }
            Button("Keep", role: .cancel) { removing = nil }
        } message: { _ in
            Text("They won't be able to open the admin any more. Their sign-in account stays, so you can add them again later.")
        }
    }

    private func row(_ member: Member) -> some View {
        let locked = member.owner == true || member.uid == myUid
        return VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 12) {
                Text(String((member.name.isEmpty ? member.email : member.name).prefix(1)).uppercased())
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(.white)
                    .frame(width: 38, height: 38)
                    .background(Color(red: 0.02, green: 0.09, blue: 0.22), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text((member.name.isEmpty ? member.email : member.name) + (member.uid == myUid ? " (you)" : ""))
                        .font(.system(size: 16, weight: .semibold))
                    Text(member.email)
                        .font(.system(size: 13))
                        .foregroundColor(.secondary)
                }
                Spacer()
            }
            Text(summary(member))
                .font(.system(size: 13, weight: .medium))
                .foregroundColor(member.active ? (member.full ? .green : .secondary) : .red)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.vertical, 4)
        .opacity(member.active ? 1 : 0.6)
        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
            if !locked {
                Button(role: .destructive) { removing = member } label: { Label("Remove", systemImage: "trash") }
                Button { Task { await setActive(member, !member.active) } } label: {
                    Label(member.active ? "Switch off" : "Switch on", systemImage: member.active ? "pause.circle" : "play.circle")
                }
                .tint(.orange)
            }
        }
    }

    private func summary(_ member: Member) -> String {
        if !member.active { return "Switched off" }
        if member.full { return member.owner == true ? "Owner · full access" : "Full access" }
        return member.permissions.map(AdminAccess.label(for:)).joined(separator: " · ")
    }

    // MARK: - Server

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            members = try await AdminTeamAPI.call("list").members ?? []
            error = nil
        } catch {
            self.error = error.localizedDescription
            if members == nil { members = [] }
        }
    }

    private func setActive(_ member: Member, _ active: Bool) async {
        do {
            _ = try await AdminTeamAPI.call("update", ["uid": member.uid, "active": active])
            note = active ? "\(member.name) can sign in again" : "\(member.name) is switched off"
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func remove(_ member: Member) async {
        removing = nil
        do {
            _ = try await AdminTeamAPI.call("remove", ["uid": member.uid])
            note = "\(member.name) removed from the team"
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Add a person, or change what they can use.
private struct AdminTeamForm: View {
    @State var draft: AdminTeamView.Draft
    let onSaved: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var isSaving = false
    @State private var error: String?

    private var canSave: Bool {
        !draft.name.trimmingCharacters(in: .whitespaces).isEmpty
            && (!draft.isNew || !draft.email.trimmingCharacters(in: .whitespaces).isEmpty)
            && (draft.full || !draft.permissions.isEmpty)
            && !isSaving
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Their name", text: $draft.name)
                        .textContentType(.name)
                    if draft.isNew {
                        TextField("Their email", text: $draft.email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("A password for them (8+ characters)", text: $draft.password)
                            .textContentType(.newPassword)
                    } else {
                        LabeledContent("Email", value: draft.email)
                    }
                } footer: {
                    if draft.isNew {
                        Text("Give them this email and password to sign in. If the email already has an account (for example they use Google on the website), the password is ignored and they keep signing in the way they do now.")
                    }
                }

                Section {
                    Toggle(isOn: $draft.full) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Full access").font(.system(size: 16, weight: .semibold))
                            Text("Everything, including adding and removing people here.")
                                .font(.system(size: 13))
                                .foregroundColor(.secondary)
                        }
                    }
                    .tint(AdminStyle.brand)
                }

                if !draft.full {
                    Section("What they can use") {
                        ForEach(AdminAccess.sections, id: \.id) { section in
                            Toggle(isOn: Binding(
                                get: { draft.permissions.contains(section.id) },
                                set: { on in
                                    if on { draft.permissions.insert(section.id) } else { draft.permissions.remove(section.id) }
                                }
                            )) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(section.label).font(.system(size: 16, weight: .semibold))
                                    Text(section.note)
                                        .font(.system(size: 13))
                                        .foregroundColor(.secondary)
                                }
                            }
                            .tint(AdminStyle.brand)
                        }
                    }
                }

                if let error {
                    Section { Text(error).foregroundColor(.red) }
                }
            }
            .navigationTitle(draft.isNew ? "Add a person" : draft.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if isSaving {
                        ProgressView()
                    } else {
                        Button(draft.isNew ? "Add" : "Save") { Task { await save() } }
                            .disabled(!canSave)
                    }
                }
            }
        }
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        // In the list's order, so the server and the website see the same thing.
        let permissions = AdminAccess.sections.map(\.id).filter { draft.permissions.contains($0) }
        do {
            if draft.isNew {
                let reply = try await AdminTeamAPI.call("add", [
                    "name": draft.name, "email": draft.email, "password": draft.password,
                    "full": draft.full, "permissions": permissions,
                ])
                onSaved(reply.existingAccount == true
                        ? "\(draft.name) added. They sign in with the account they already have."
                        : "\(draft.name) added. Give them their email and password.")
            } else {
                _ = try await AdminTeamAPI.call("update", [
                    "uid": draft.uid, "name": draft.name, "full": draft.full, "permissions": permissions,
                ])
                onSaved("\(draft.name)'s access saved")
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// public/api/staff/team.php, as the signed-in owner.
enum AdminTeamAPI {
    struct Reply: Decodable {
        let members: [AdminTeamView.Member]?
        let existingAccount: Bool?
        let error: String?
    }

    static func call(_ action: String, _ extra: [String: Any] = [:]) async throws -> Reply {
        guard let user = Auth.auth().currentUser else {
            throw NSError(domain: "DASHit", code: 401, userInfo: [NSLocalizedDescriptionKey: "Please sign in again."])
        }
        var body = extra
        body["id_token"] = try await user.getIDToken()
        body["action"] = action
        var request = URLRequest(url: URL(string: "https://dashit.co.in/api/staff/team.php")!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        request.timeoutInterval = 30
        let (data, response) = try await URLSession.shared.data(for: request)
        let reply = (try? JSONDecoder().decode(Reply.self, from: data)) ?? Reply(members: nil, existingAccount: nil, error: nil)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw NSError(domain: "DASHit", code: status, userInfo: [NSLocalizedDescriptionKey: reply.error ?? "Something went wrong. Please try again."])
        }
        return reply
    }
}


/// One team member: a switch for each section, saved the moment it's flipped,
/// plus switching them off and removing them.
private struct AdminTeamMemberPage: View {
    let onChanged: () async -> Void
    private let uid: String
    private let email: String
    private let name: String
    @State private var full: Bool
    @State private var permissions: Set<String>
    @State private var active: Bool
    @State private var isSaving = false
    @State private var error: String?
    @State private var saved: String?
    @State private var isRemoveConfirmOpen = false
    /// A new password typed for them, and whether it is shown.
    @State private var newPassword = ""
    @State private var isPasswordVisible = false
    @Environment(\.dismiss) private var dismiss

    init(member: AdminTeamView.Member, onChanged: @escaping () async -> Void) {
        self.onChanged = onChanged
        uid = member.uid
        email = member.email
        name = member.name.isEmpty ? member.email : member.name
        _full = State(initialValue: member.full)
        _permissions = State(initialValue: Set(member.permissions))
        _active = State(initialValue: member.active)
    }

    var body: some View {
        Form {
            Section {
                LabeledContent("Email", value: email)
                Toggle("Can sign in", isOn: Binding(get: { active }, set: { on in
                    active = on
                    Task { await save(["active": on]) { active = !on } }
                }))
                .tint(.green)
            } footer: {
                Text(active ? "Switch off to block them for now without removing them." : "Switched off: they can't open the admin until you switch them back on.")
            }

            Section {
                Toggle(isOn: Binding(get: { full }, set: { on in
                    let before = (full, permissions)
                    full = on
                    if on { permissions = Set(AdminAccess.sections.map(\.id)) }
                    Task { await saveAccess { full = before.0; permissions = before.1 } }
                })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Full access").font(.system(size: 16, weight: .semibold))
                        Text("Everything, including adding and removing people.")
                            .font(.system(size: 13))
                            .foregroundColor(.secondary)
                    }
                }
                .tint(AdminStyle.brand)
            }

            if !full {
                Section {
                    ForEach(AdminAccess.sections, id: \.id) { section in
                        Toggle(isOn: Binding(
                            get: { permissions.contains(section.id) },
                            set: { on in
                                if !on && permissions == [section.id] {
                                    error = "Leave at least one section on, or switch them off instead."
                                    return
                                }
                                let before = permissions
                                if on { permissions.insert(section.id) } else { permissions.remove(section.id) }
                                Task { await saveAccess { permissions = before } }
                            }
                        )) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(section.label).font(.system(size: 16, weight: .semibold))
                                Text(section.note)
                                    .font(.system(size: 13))
                                    .foregroundColor(.secondary)
                            }
                        }
                        .tint(AdminStyle.brand)
                    }
                } header: {
                    Text("What they can use")
                } footer: {
                    Text("Changes save as you flip them. They see them the next time they open the admin.")
                }
            }

            if let error {
                Section { Text(error).foregroundColor(.red) }
            } else if let saved {
                Section { Label(saved, systemImage: "checkmark.circle.fill").foregroundColor(.green) }
            }

            Section {
                HStack {
                    Group {
                        if isPasswordVisible {
                            TextField("New password (8+ characters)", text: $newPassword)
                        } else {
                            SecureField("New password (8+ characters)", text: $newPassword)
                        }
                    }
                    .textContentType(.newPassword)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    Button {
                        isPasswordVisible.toggle()
                    } label: {
                        Image(systemName: isPasswordVisible ? "eye.slash" : "eye")
                            .foregroundColor(.secondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(isPasswordVisible ? "Hide password" : "Show password")
                }
                Button("Set new password") { Task { await setPassword() } }
                    .disabled(newPassword.count < 8)
            } header: {
                Text("Sign-in")
            } footer: {
                Text("They sign in with \(email) and this password, on the iPhone admin and the website admin. Tell them the new one yourself.")
            }

            Section {
                Button("Remove from the team", role: .destructive) { isRemoveConfirmOpen = true }
            }
        }
        .disabled(isSaving)
        .navigationTitle(name)
        .toolbar {
            if isSaving {
                ToolbarItem(placement: .topBarTrailing) { ProgressView() }
            }
        }
        .confirmationDialog("Remove \(name)?", isPresented: $isRemoveConfirmOpen, titleVisibility: .visible) {
            Button("Remove", role: .destructive) { Task { await remove() } }
            Button("Keep", role: .cancel) {}
        } message: {
            Text("They won't be able to open the admin any more. Their sign-in account stays, so you can add them again later.")
        }
    }

    private func saveAccess(undo: @escaping () -> Void) async {
        let list = AdminAccess.sections.map(\.id).filter { permissions.contains($0) }
        await save(["full": full, "permissions": list], undo: undo)
    }

    /// Saves `patch` to the server; if it's refused, `undo` puts the switch back.
    private func save(_ patch: [String: Any], undo: @escaping () -> Void) async {
        isSaving = true
        defer { isSaving = false }
        var body = patch
        body["uid"] = uid
        do {
            _ = try await AdminTeamAPI.call("update", body)
            error = nil
            saved = "Saved"
            await onChanged()
        } catch {
            undo()
            saved = nil
            self.error = error.localizedDescription
        }
    }

    /// Gives them a new password for their email sign-in.
    private func setPassword() async {
        isSaving = true
        defer { isSaving = false }
        do {
            _ = try await AdminTeamAPI.call("password", ["uid": uid, "password": newPassword])
            newPassword = ""
            isPasswordVisible = false
            error = nil
            saved = "New password set"
        } catch {
            saved = nil
            self.error = error.localizedDescription
        }
    }

    private func remove() async {
        isSaving = true
        defer { isSaving = false }
        do {
            _ = try await AdminTeamAPI.call("remove", ["uid": uid])
            await onChanged()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
