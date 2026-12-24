import Foundation
import FirebaseAuth
import FirebaseFirestore

/// Which parts of the admin this account may use. Full admins (the owner
/// accounts, and staff/{uid}.role "admin") use everything; a team member
/// (role "manager") uses only the sections the owner ticked under Team
/// (public/api/staff/team.php writes staff/{uid}.permissions).
///
/// Hiding a section is for the screen only: firestore.rules (can()) and the
/// server (dashit_staff_can) refuse the changes too. Same list as the website
/// (src/lib/adminAccess.js).
public struct AdminAccess: Equatable {
    public static let sections: [(id: String, label: String, note: String)] = [
        ("orders", "Orders", "See and pack orders, cancel them, give credit back"),
        ("riders", "Riders", "Riders, live deliveries, approve new riders"),
        ("stock", "Stock & items", "Stock, add items, distributors, CSV"),
        ("restock", "Restock requests", "What shoppers asked for, restock it, tell them"),
        ("analytics", "Sales & analytics", "Sales, items sold, lifetime numbers"),
        ("notify", "Notify & cart reminders", "Send notifications to customers"),
        ("offers", "Discounts", "Coupons and offers"),
        ("spotlight", "Special tab", "The gold tab on the home screen"),
        ("settings", "Shop settings", "Open or close the shop, fees, wallet credit"),
        ("partners", "Partners", "Other shops on DASHit"),
    ]

    public let isFull: Bool
    public let allowed: Set<String>
    public let name: String

    public static let full = AdminAccess(isFull: true, allowed: Set(sections.map(\.id)), name: "")

    public func can(_ section: String) -> Bool { isFull || allowed.contains(section) }

    public static func label(for section: String) -> String {
        sections.first { $0.id == section }?.label ?? section
    }

    private static let ownerEmails: Set<String> = [
        "m4k3ditz@gmail.com", "soulspeedmc67@gmail.com", "kanyualeem416@gmail.com", "mirmanal.mm@gmail.com",
    ]
    private static let ownerUids: Set<String> = [
        "DOf5enic8SXBZTupGJbxDrNdrOt2", "s1jkY9BfGNQBqeykkvFtzsVAqLq1",
        "mWN8b37A5FXMHnUaSf6SbTLiDej1", "06RRC5cz6JUIJPyoP5LUPNLFbeB3",
    ]

    static func ownsShop(_ user: User) -> Bool {
        ownerUids.contains(user.uid) || (user.isEmailVerified && ownerEmails.contains(user.email?.lowercased() ?? ""))
    }

    /// What `user` may do in the admin, or nil when they're not on the team
    /// (or the owner switched them off).
    public static func load(for user: User) async -> AdminAccess? {
        if ownsShop(user) {
            return .full
        }
        guard let snapshot = try? await Firestore.firestore().collection("staff").document(user.uid).getDocument(),
              let data = snapshot.data(),
              (data["active"] as? Bool) == true else { return nil }
        let name = (data["name"] as? String) ?? ""
        switch data["role"] as? String {
        case "admin":
            return AdminAccess(isFull: true, allowed: full.allowed, name: name)
        case "manager":
            let given = Set((data["permissions"] as? [String]) ?? [])
            let allowed = Set(sections.map(\.id)).intersection(given)
            return allowed.isEmpty ? nil : AdminAccess(isFull: false, allowed: allowed, name: name)
        default:
            return nil
        }
    }
}
