<?php
/*
 * "Team" in the admin apps: who else can open the admin, and which sections
 * each of them may use. Only a full admin (the owner accounts, or
 * staff/{uid}.role == "admin") may call this; nobody can give themselves more.
 *
 * POST { "id_token", "action": "list" }
 *   -> 200 { "members": [ { uid, name, email, role, full, permissions, active, createdAt } ],
 *            "sections": [...] }
 *
 * POST { "id_token", "action": "add", "name", "email", "password"?, "full"?: bool, "permissions": [...] }
 *   -> 200 { "member": {...}, "existingAccount": bool }
 *      A new email gets an account with that password (8+ characters), which the
 *      owner passes on. An email that already has an account (they already sign
 *      in with Google, say) is added as it is: its password is never set or
 *      changed here, so nobody's account can be taken over through this.
 *
 * POST { "id_token", "action": "update", "uid", "full"?, "permissions"?, "active"?, "name"? }
 * POST { "id_token", "action": "remove", "uid" }
 * POST { "id_token", "action": "password", "uid", "password" }   (8+ characters)
 *      Remove takes away their admin access; their sign-in account stays.
 *
 * Permissions are checked against DASHIT_STAFF_SECTIONS (_firebase.php). The
 * Firestore rules (can() in firestore.rules) read the same staff/{uid} fields.
 */
require __DIR__ . '/../push/_push.php';

dashit_push_preflight();
dashit_rate_limit('staff-team', 120);
$body = dashit_json_body();
[$account, $claims] = dashit_push_caller($body);
$access = dashit_staff_access($account, $claims);
if (!$access['full']) {
    dashit_respond(403, ['error' => 'Only the shop owner can manage the team.']);
}
$callerUid = (string) ($claims['sub'] ?? '');
$action = (string) ($body['action'] ?? 'list');

const DASHIT_TEAM_OWNER_UIDS = [
    'DOf5enic8SXBZTupGJbxDrNdrOt2', 's1jkY9BfGNQBqeykkvFtzsVAqLq1',
    'mWN8b37A5FXMHnUaSf6SbTLiDej1', '06RRC5cz6JUIJPyoP5LUPNLFbeB3',
];
const DASHIT_TEAM_OWNER_EMAILS = [
    'm4k3ditz@gmail.com', 'soulspeedmc67@gmail.com', 'kanyualeem416@gmail.com', 'mirmanal.mm@gmail.com',
];

/** Only known section names, each once, in the usual order. */
$cleanPermissions = function ($given): array {
    if (!is_array($given)) return [];
    $wanted = array_map('strval', $given);
    return array_values(array_filter(DASHIT_STAFF_SECTIONS, fn ($s) => in_array($s, $wanted, true)));
};

$memberOut = function (string $uid, array $doc): array {
    $role = (string) ($doc['role'] ?? '');
    $isOwner = in_array($uid, DASHIT_TEAM_OWNER_UIDS, true)
        || in_array(strtolower((string) ($doc['email'] ?? '')), DASHIT_TEAM_OWNER_EMAILS, true);
    return [
        'uid' => $uid,
        'name' => (string) ($doc['name'] ?? $doc['displayName'] ?? ''),
        'email' => (string) ($doc['email'] ?? ''),
        'role' => $role,
        'full' => $role === 'admin',
        'owner' => $isOwner,
        'permissions' => $role === 'admin' ? DASHIT_STAFF_SECTIONS
            : array_values(array_intersect(DASHIT_STAFF_SECTIONS, array_map('strval', is_array($doc['permissions'] ?? null) ? $doc['permissions'] : []))),
        'active' => ($doc['active'] ?? false) === true,
        'createdAt' => strtotime((string) ($doc['createdAt'] ?? '')) ?: null,
    ];
};

/** A team member's uid from the request, never an owner's or the caller's own. */
$targetUid = function () use ($body, $callerUid): string {
    $uid = is_string($body['uid'] ?? null) ? trim($body['uid']) : '';
    if ($uid === '' || strlen($uid) > 128 || !preg_match('/^[A-Za-z0-9]+$/', $uid)) {
        dashit_respond(400, ['error' => 'That person is not valid.']);
    }
    if (in_array($uid, DASHIT_TEAM_OWNER_UIDS, true)) {
        dashit_respond(403, ['error' => "The owner's account can't be changed here."]);
    }
    if ($uid === $callerUid) {
        dashit_respond(403, ['error' => "You can't change your own access."]);
    }
    return $uid;
};

/** staff/{uid} of a team member (admin or manager), or a 404. */
$memberDoc = function (string $uid) use ($account): array {
    $doc = dashit_firestore_get($account, "staff/$uid");
    if (!is_array($doc) || !in_array($doc['role'] ?? '', ['admin', 'manager'], true)) {
        dashit_respond(404, ['error' => "That person isn't on the team."]);
    }
    if (in_array(strtolower((string) ($doc['email'] ?? '')), DASHIT_TEAM_OWNER_EMAILS, true)) {
        dashit_respond(403, ['error' => "The owner's account can't be changed here."]);
    }
    return $doc;
};

if ($action === 'list') {
    $members = [];
    foreach (['admin', 'manager'] as $role) {
        foreach (dashit_firestore_where($account, 'staff', 'role', $role, 200) as [$uid, $doc]) {
            $members[] = $memberOut($uid, $doc);
        }
    }
    usort($members, fn ($a, $b) => [$b['owner'], $b['full'], $a['name']] <=> [$a['owner'], $a['full'], $b['name']]);
    dashit_respond(200, ['members' => $members, 'sections' => DASHIT_STAFF_SECTIONS]);
}

if ($action === 'add') {
    $name = trim((string) ($body['name'] ?? ''));
    $email = strtolower(trim((string) ($body['email'] ?? '')));
    $password = (string) ($body['password'] ?? '');
    $full = ($body['full'] ?? false) === true;
    $permissions = $full ? DASHIT_STAFF_SECTIONS : $cleanPermissions($body['permissions'] ?? []);
    if ($name === '' || mb_strlen($name) > 80) {
        dashit_respond(400, ['error' => 'Enter their name.']);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 200) {
        dashit_respond(400, ['error' => 'Enter a valid email address.']);
    }
    if (in_array($email, DASHIT_TEAM_OWNER_EMAILS, true)) {
        dashit_respond(409, ['error' => 'That is already an owner account with full access.']);
    }
    if (!$full && !$permissions) {
        dashit_respond(400, ['error' => 'Tick at least one section they can use.']);
    }

    // Already has a sign-in account? Then add that account as it is.
    [$status, $found] = dashit_auth_admin($account, 'accounts:lookup', ['email' => [$email]]);
    if ($status < 200 || $status >= 300) {
        dashit_respond(502, ['error' => "Couldn't check that email just now. Please try again."]);
    }
    $existing = $found['users'][0] ?? null;
    if (is_array($existing)) {
        $uid = (string) ($existing['localId'] ?? '');
        if (in_array($uid, DASHIT_TEAM_OWNER_UIDS, true)) {
            dashit_respond(409, ['error' => 'That is already an owner account with full access.']);
        }
        $current = dashit_firestore_get($account, "staff/$uid");
        if (is_array($current) && ($current['role'] ?? '') === 'driver') {
            dashit_respond(409, ['error' => "That email is a rider's account. Use a different email for the admin."]);
        }
        if (is_array($current) && in_array($current['role'] ?? '', ['admin', 'manager'], true)) {
            dashit_respond(409, ['error' => 'They are already on the team. Change their access instead.']);
        }
    } else {
        if (strlen($password) < 8 || strlen($password) > 100) {
            dashit_respond(400, ['error' => 'Choose a password of at least 8 characters for them.']);
        }
        [$status, $created] = dashit_auth_admin($account, 'accounts', [
            'email' => $email,
            'password' => $password,
            'displayName' => $name,
        ]);
        $uid = (string) ($created['localId'] ?? '');
        if ($status < 200 || $status >= 300 || $uid === '') {
            $why = (string) ($created['error']['message'] ?? '');
            dashit_respond(502, ['error' => str_contains($why, 'WEAK_PASSWORD')
                ? 'That password is too weak. Choose a longer one.'
                : "Couldn't create their account just now. Please try again."]);
        }
    }

    $now = new DateTimeImmutable();
    $doc = [
        'role' => $full ? 'admin' : 'manager',
        'active' => true,
        'name' => $name,
        'email' => $email,
        'permissions' => $permissions,
        'addedBy' => $callerUid,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];
    if (!dashit_firestore_set($account, "staff/$uid", $doc)) {
        dashit_respond(502, ['error' => "Couldn't save their access. Please try again."]);
    }
    dashit_respond(200, ['member' => $memberOut($uid, array_merge($doc, ['createdAt' => $now->format(DATE_ATOM)])), 'existingAccount' => is_array($existing)]);
}

if ($action === 'update') {
    $uid = $targetUid();
    $doc = $memberDoc($uid);
    $patch = ['updatedAt' => new DateTimeImmutable()];
    if (array_key_exists('full', $body)) {
        $patch['role'] = $body['full'] === true ? 'admin' : 'manager';
    }
    $role = $patch['role'] ?? (string) $doc['role'];
    if (array_key_exists('permissions', $body) || isset($patch['role'])) {
        $permissions = $role === 'admin' ? DASHIT_STAFF_SECTIONS
            : $cleanPermissions($body['permissions'] ?? ($doc['permissions'] ?? []));
        if ($role === 'manager' && !$permissions) {
            dashit_respond(400, ['error' => 'Tick at least one section, or turn their access off instead.']);
        }
        $patch['permissions'] = $permissions;
    }
    if (array_key_exists('active', $body)) {
        $patch['active'] = $body['active'] === true;
    }
    if (array_key_exists('name', $body)) {
        $name = trim((string) $body['name']);
        if ($name === '' || mb_strlen($name) > 80) dashit_respond(400, ['error' => 'Enter their name.']);
        $patch['name'] = $name;
    }
    if (!dashit_firestore_merge($account, "staff/$uid", $patch)) {
        dashit_respond(502, ['error' => "Couldn't save that. Please try again."]);
    }
    dashit_respond(200, ['member' => $memberOut($uid, array_merge($doc, $patch, ['updatedAt' => null]))]);
}

/* A new password for a team member's sign-in (email and password). Never an
   owner's or the caller's own, like every change here. An account that only
   signed in with Google gets the password as a second way in. */
if ($action === 'password') {
    $uid = $targetUid();
    $memberDoc($uid);
    $password = (string) ($body['password'] ?? '');
    if (strlen($password) < 8 || strlen($password) > 100) {
        dashit_respond(400, ['error' => 'Choose a password of at least 8 characters.']);
    }
    [$status, $reply] = dashit_auth_admin($account, 'accounts:update', [
        'localId' => $uid,
        'password' => $password,
    ]);
    if ($status < 200 || $status >= 300) {
        $why = (string) ($reply['error']['message'] ?? '');
        dashit_respond(502, ['error' => str_contains($why, 'WEAK_PASSWORD')
            ? 'That password is too weak. Choose a longer one.'
            : "Couldn't change their password just now. Please try again."]);
    }
    dashit_respond(200, ['passwordSet' => true]);
}

if ($action === 'remove') {
    $uid = $targetUid();
    $memberDoc($uid);
    dashit_firestore_delete($account, "staff/$uid");
    dashit_respond(200, ['removed' => true]);
}

dashit_respond(400, ['error' => 'Unknown action.']);
