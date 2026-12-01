import React, { useCallback, useEffect, useState } from "react";
import { UserCog, UserPlus, RefreshCw, Pencil, Trash2, Eye, EyeOff, ShieldCheck, KeyRound } from "lucide-react";
import { IOS, Section, Row, Toggle, Field, FieldRow, Pill, FormSheet, ConfirmSheet, EmptyState } from "./ios";
import { getFirebaseAuth } from "../../lib/firebase";
import { SECTIONS } from "../../lib/adminAccess";

const ENDPOINT = "https://dashit.co.in/api/staff/team.php";

/** Calls staff/team.php as the signed-in owner. */
async function callTeam(action, extra = {}) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: await user.getIdToken(), action, ...extra }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

const EMPTY_FORM = { uid: "", name: "", email: "", password: "", full: false, permissions: ["orders"] };

/**
 * "Team": other people who can open the admin, and which sections each may
 * use. Ticking a section lets them open it and change things there; the
 * database rules and the server refuse everything else. Only a full admin
 * sees this screen. Same as the iPhone admin's AdminTeamView.swift.
 */
export default function TeamView({ darkMode = false, showToast, currentUid = "" }) {
  const [members, setMembers] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(null); // EMPTY_FORM-shaped while the sheet is open
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [removing, setRemoving] = useState(null);
  // "Set a new password": the person it's for, and what's typed.
  const [passwordFor, setPasswordFor] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const setPassword = async () => {
    if (!passwordFor || newPassword.length < 8) return;
    setSaving(true);
    setPasswordError("");
    try {
      await callTeam("password", { uid: passwordFor.uid, password: newPassword });
      showToast?.(`New password set for ${passwordFor.name || passwordFor.email}. Tell them yourself.`);
      setPasswordFor(null);
      setNewPassword("");
    } catch (e) {
      setPasswordError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await callTeam("list");
      setMembers(data.members || []);
    } catch (e) {
      setError(e.message);
      setMembers((prev) => prev || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isNew = form && !form.uid;
  const toggleSection = (id) =>
    setForm((f) => ({ ...f, permissions: f.permissions.includes(id) ? f.permissions.filter((x) => x !== id) : [...f.permissions, id] }));

  const openAdd = () => {
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setShowPassword(false);
  };
  const openEdit = (m) => {
    setForm({ uid: m.uid, name: m.name, email: m.email, password: "", full: m.full, permissions: m.permissions || [] });
    setFormError("");
  };

  const save = async () => {
    setSaving(true);
    setFormError("");
    try {
      if (isNew) {
        const data = await callTeam("add", {
          name: form.name,
          email: form.email,
          password: form.password,
          full: form.full,
          permissions: form.permissions,
        });
        showToast?.(
          data.existingAccount
            ? `${form.name} added. They sign in with the account they already have for ${form.email}.`
            : `${form.name} added. Give them their email and password to sign in.`
        );
      } else {
        await callTeam("update", { uid: form.uid, name: form.name, full: form.full, permissions: form.permissions });
        showToast?.(`${form.name}'s access saved`);
      }
      setForm(null);
      await load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  };

  /* Changes one person's access straight from the list: shown at once, saved
     to the server, put back if it refuses (say, the last section turned off). */
  const [savingUid, setSavingUid] = useState(null);
  const changeAccess = async (m, patch) => {
    const next = { ...m, ...patch };
    if (!next.full && next.permissions.length === 0) {
      setError(`${m.name || m.email} needs at least one section. Switch them off instead to block everything.`);
      return;
    }
    setError("");
    setSavingUid(m.uid);
    setMembers((list) => list.map((x) => (x.uid === m.uid ? next : x)));
    try {
      await callTeam("update", { uid: m.uid, full: next.full, permissions: next.permissions });
      showToast?.(`${m.name || m.email}'s access saved`);
    } catch (e) {
      setMembers((list) => list.map((x) => (x.uid === m.uid ? m : x)));
      setError(e.message);
    } finally {
      setSavingUid(null);
    }
  };
  const toggleMemberSection = (m, id) =>
    changeAccess(m, {
      permissions: m.permissions.includes(id)
        ? m.permissions.filter((x) => x !== id)
        : SECTIONS.map((s) => s.id).filter((x) => x === id || m.permissions.includes(x)),
    });

  const setActive = async (m, active) => {
    try {
      await callTeam("update", { uid: m.uid, active });
      showToast?.(active ? `${m.name} can sign in again` : `${m.name} is switched off`);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setSaving(true);
    try {
      await callTeam("remove", { uid: removing.uid });
      showToast?.(`${removing.name} removed from the team`);
      setRemoving(null);
      await load();
    } catch (e) {
      setError(e.message);
      setRemoving(null);
    } finally {
      setSaving(false);
    }
  };

  const label = (id) => SECTIONS.find((s) => s.id === id)?.label || id;
  const canSave =
    form && form.name.trim() && (!isNew || form.email.trim()) && (form.full || form.permissions.length > 0) && !saving;

  return (
    <div className="space-y-7 max-w-2xl">
      <Section footer="They sign in to this admin (iPhone or website) with the email and password you give them, and see only what you tick.">
        <Row icon={UserPlus} label="Add a person" onClick={openAdd} />
        <Row icon={RefreshCw} label={loading ? "Checking…" : "Refresh the list"} onClick={loading ? undefined : load} />
      </Section>

      {error && (
        <Section>
          <div className="ios-row px-4 py-3 text-[15px]" style={{ color: IOS.red }}>
            {error}
          </div>
        </Section>
      )}

      {members && members.length === 0 && !error && <EmptyState icon={UserPlus} title="Nobody else yet" detail="Add a person to give them access." />}

      {members &&
        members.map((m) => {
          const locked = m.owner || m.uid === currentUid;
          const busy = savingUid === m.uid;
          return (
            <Section
              key={m.uid}
              footer={
                locked
                  ? m.uid === currentUid
                    ? "This is you."
                    : "The shop owner always has full access."
                  : busy
                  ? "Saving…"
                  : "Changes save as you flip them. They see them the next time they open the admin."
              }
            >
              <div className="ios-row flex items-center gap-3 px-4 py-2.5">
                <span className="w-10 h-10 rounded-full flex items-center justify-center text-[15px] font-bold text-white shrink-0" style={{ backgroundColor: "#061838" }}>
                  {(m.name || m.email || "?").slice(0, 1).toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[16px] font-semibold truncate">
                    {m.name || m.email}
                    {m.uid === currentUid && <span className="ml-1.5 text-[13px] font-normal ios-secondary">(you)</span>}
                  </p>
                  <p className="text-[13px] ios-secondary truncate">{m.email}</p>
                </div>
                {locked && (
                  <Pill color={m.full ? IOS.green : "#8E8E93"} filled={false}>
                    <ShieldCheck className="w-3 h-3" /> {m.full ? "Full access" : m.permissions.map(label).join(", ")}
                  </Pill>
                )}
              </div>

              {!locked && (
                <>
                  <Row label="Can sign in">
                    <Toggle checked={m.active !== false} onChange={(on) => setActive(m, on)} label={`${m.name || m.email} can sign in`} />
                  </Row>
                  <Row label="Full access" detail="Everything, including adding and removing people.">
                    <Toggle
                      checked={m.full}
                      disabled={busy}
                      label={`${m.name || m.email} has full access`}
                      onChange={(on) => changeAccess(m, { full: on, permissions: on ? SECTIONS.map((s) => s.id) : m.permissions })}
                    />
                  </Row>
                  {!m.full &&
                    SECTIONS.map((sec) => (
                      <Row key={sec.id} label={sec.label} detail={sec.note} className="pl-8">
                        <Toggle
                          checked={m.permissions.includes(sec.id)}
                          disabled={busy}
                          label={`${m.name || m.email} can use ${sec.label}`}
                          onChange={() => toggleMemberSection(m, sec.id)}
                        />
                      </Row>
                    ))}
                  <Row onClick={() => openEdit(m)}>
                    <span className="flex-1 flex items-center gap-2 text-[16px]" style={{ color: IOS.brand }}>
                      <Pencil className="w-4 h-4" /> Change their name
                    </span>
                  </Row>
                  <Row
                    onClick={() => {
                      setPasswordFor(m);
                      setNewPassword("");
                      setPasswordError("");
                      setShowPassword(false);
                    }}
                  >
                    <span className="flex-1 flex items-center gap-2 text-[16px]" style={{ color: IOS.brand }}>
                      <KeyRound className="w-4 h-4" /> Set a new password
                    </span>
                  </Row>
                  <Row onClick={() => setRemoving(m)}>
                    <span className="flex-1 flex items-center gap-2 text-[16px]" style={{ color: IOS.red }}>
                      <Trash2 className="w-4 h-4" /> Remove from the team
                    </span>
                  </Row>
                </>
              )}
            </Section>
          );
        })}

      {/* Add or change a person */}
      <FormSheet
        open={Boolean(form)}
        title={form ? (isNew ? "Add a person" : `${form.name || form.email}`) : ""}
        onCancel={() => setForm(null)}
        onSave={save}
        saveLabel={isNew ? "Add" : "Save"}
        canSave={!!canSave}
        busy={saving}
      >
        {form && (
          <>
            <Section
              footer={
                isNew
                  ? "Give them this email and password to sign in, on the website admin and the iPhone admin. If the email already has an account (for example they use Google on the website), the password is ignored; they can set one with “Forgot password” on the website admin."
                  : undefined
              }
            >
              <FieldRow placeholder="Their name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Their name" autoFocus />
              {isNew && (
                <>
                  <FieldRow type="email" autoComplete="off" placeholder="Their email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Their email" />
                  <div className="ios-row flex items-center gap-2 px-4 min-h-[44px] py-2">
                    <Field
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="A password for them (8+ characters)"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      aria-label="A password for them"
                    />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="p-1 cursor-pointer ios-secondary">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </>
              )}
            </Section>

            <Section>
              <Row label="Full access" detail="Everything, including adding and removing people here.">
                <Toggle checked={form.full} onChange={(on) => setForm({ ...form, full: on })} label="Full access" />
              </Row>
            </Section>

            {!form.full && (
              <Section title="What they can use">
                {SECTIONS.map((s) => (
                  <Row key={s.id} label={s.label} detail={s.note}>
                    <Toggle checked={form.permissions.includes(s.id)} onChange={() => toggleSection(s.id)} label={s.label} />
                  </Row>
                ))}
              </Section>
            )}

            {formError && (
              <Section>
                <div className="ios-row px-4 py-3 text-[15px]" style={{ color: IOS.red }}>
                  {formError}
                </div>
              </Section>
            )}
          </>
        )}
      </FormSheet>

      {/* A new password for one person's email sign-in */}
      <FormSheet
        open={Boolean(passwordFor)}
        title="New password"
        onCancel={() => setPasswordFor(null)}
        onSave={setPassword}
        saveLabel="Set"
        canSave={newPassword.length >= 8}
        busy={saving}
      >
        {passwordFor && (
          <>
            <Section
              footer={`${passwordFor.name || passwordFor.email} signs in with ${passwordFor.email} and this password, on the iPhone admin and the website admin. Tell them the new one yourself.`}
            >
              <div className="ios-row flex items-center gap-2 px-4 min-h-[44px] py-2">
                <Field
                  autoFocus
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="New password (8+ characters)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  aria-label="New password"
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="p-1 cursor-pointer ios-secondary">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Section>
            {passwordError && (
              <Section>
                <div className="ios-row px-4 py-3 text-[15px]" style={{ color: IOS.red }}>
                  {passwordError}
                </div>
              </Section>
            )}
          </>
        )}
      </FormSheet>

      <ConfirmSheet
        open={Boolean(removing)}
        title={`Remove ${removing?.name || removing?.email || ""}?`}
        message="They won't be able to open the admin any more. Their sign-in account stays, so you can add them again later."
        confirmLabel="Remove"
        cancelLabel="Keep"
        busy={saving}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </div>
  );
}
