import React, { useCallback, useEffect, useState } from "react";
import { UserCog, UserPlus, RefreshCw, Pencil, Trash2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import AdminSheet from "./AdminSheet";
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

  const card = darkMode ? "bg-[#14161E] border-zinc-800" : "bg-white border-slate-200 shadow-xs";
  const muted = darkMode ? "text-zinc-400" : "text-slate-500";
  const strong = darkMode ? "text-white" : "text-slate-900";
  const ghost = darkMode ? "border-zinc-800 text-zinc-300 hover:bg-zinc-800" : "border-slate-200 text-slate-600 hover:bg-slate-50";
  const field = `w-full h-11 px-3.5 rounded-xl border text-sm font-semibold outline-none focus:border-[#FF5B00] ${
    darkMode ? "bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-500" : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
  }`;
  const label = (id) => SECTIONS.find((s) => s.id === id)?.label || id;
  const canSave =
    form && form.name.trim() && (!isNew || form.email.trim()) && (form.full || form.permissions.length > 0) && !saving;

  return (
    <div className="space-y-4 mt-4">
      <div className={`rounded-2xl p-5 border flex flex-wrap items-center justify-between gap-3 ${card}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#FF5B00]/10 flex items-center justify-center shrink-0">
            <UserCog className="w-5 h-5 text-[#FF5B00]" />
          </div>
          <div className="min-w-0">
            <h2 className={`font-black text-base ${strong}`}>Team</h2>
            <p className={`text-xs ${muted}`}>People who can open this admin. Tap a section under a person to give or take it away; it saves at once.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh"
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-black disabled:opacity-50 cursor-pointer ${ghost}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-white bg-[#FF5B00] hover:bg-[#E04800] cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add a person
          </button>
        </div>
      </div>

      {error && <p className="text-sm font-semibold text-red-500">{error}</p>}

      {members && members.length === 0 && !error && (
        <p className={`text-sm text-center py-6 ${muted}`}>Nobody else yet. Add a person to give them access.</p>
      )}

      {members && members.length > 0 && (
        <ul className="space-y-2.5">
          {members.map((m) => {
            const locked = m.owner || m.uid === currentUid;
            return (
              <li key={m.uid} className={`rounded-2xl border p-4 flex flex-wrap sm:flex-nowrap items-start gap-3 ${card}`}>
                <div className="w-10 h-10 rounded-full bg-[#061838] text-white flex items-center justify-center text-sm font-black shrink-0">
                  {(m.name || m.email || "?").slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-[180px]">
                  <p className={`text-sm font-black ${strong}`}>
                    {m.name || m.email}
                    {m.uid === currentUid && <span className={`ml-1.5 text-[11px] font-semibold ${muted}`}>(you)</span>}
                  </p>
                  <p className={`text-[11px] font-semibold ${muted}`}>{m.email}</p>
                  {!locked ? (
                    /* Editable right here: tap a section to give or take it away. */
                    <div className="mt-2 space-y-2">
                      {!m.active && (
                        <span className="inline-block px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10.5px] font-black">Switched off</span>
                      )}
                      <label className={`flex items-center gap-2 text-xs font-black cursor-pointer ${strong}`}>
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-[#FF5B00]"
                          checked={m.full}
                          disabled={savingUid === m.uid}
                          onChange={(e) => changeAccess(m, { full: e.target.checked, permissions: e.target.checked ? SECTIONS.map((s) => s.id) : m.permissions })}
                        />
                        Full access <span className={`font-semibold ${muted}`}>(everything, including Team)</span>
                      </label>
                      {!m.full && (
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`What ${m.name || m.email} can use`}>
                          {SECTIONS.map((sec) => {
                            const on = m.permissions.includes(sec.id);
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                role="switch"
                                aria-checked={on}
                                title={sec.note}
                                disabled={savingUid === m.uid}
                                onClick={() => toggleMemberSection(m, sec.id)}
                                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                                  on
                                    ? "bg-[#FF5B00] border-[#FF5B00] text-white"
                                    : darkMode
                                      ? "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
                                      : "border-slate-200 text-slate-500 hover:bg-slate-50"
                                }`}
                              >
                                {on ? "✓ " : ""}
                                {sec.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {savingUid === m.uid && <p className={`text-[11px] font-semibold ${muted}`}>Saving…</p>}
                    </div>
                  ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {!m.active && (
                      <span className="px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10.5px] font-black">Switched off</span>
                    )}
                    {m.full ? (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10.5px] font-black inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Full access
                      </span>
                    ) : (
                      m.permissions.map((id) => (
                        <span key={id} className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold ${darkMode ? "bg-zinc-800 text-zinc-300" : "bg-slate-100 text-slate-600"}`}>
                          {label(id)}
                        </span>
                      ))
                    )}
                  </div>
                  )}
                </div>
                {!locked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActive(m, !m.active)}
                      className={`px-3 py-2 rounded-xl border text-xs font-black cursor-pointer ${ghost}`}
                    >
                      {m.active ? "Switch off" : "Switch on"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      aria-label={`Change ${m.name}'s name`}
                      className={`px-3 py-2 rounded-xl border text-xs font-black cursor-pointer inline-flex items-center gap-1 ${ghost}`}
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoving(m)}
                      aria-label={`Remove ${m.name}`}
                      className={`px-2.5 py-2 rounded-xl border text-xs font-black cursor-pointer text-rose-500 ${ghost}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Add or change a person */}
      <AdminSheet open={Boolean(form)} onClose={() => !saving && setForm(null)} labelledBy="team-form-title" darkMode={darkMode}>
        {form && (
          <div className="px-5 pt-2 pb-5 space-y-4 max-h-[80vh] overflow-y-auto">
            <h3 id="team-form-title" className={`text-lg font-black ${strong}`}>
              {isNew ? "Add a person" : `${form.name || form.email}'s access`}
            </h3>

            <div className="space-y-2.5">
              <input className={field} placeholder="Their name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Their name" />
              {isNew && (
                <>
                  <input
                    className={field}
                    type="email"
                    autoComplete="off"
                    placeholder="Their email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    aria-label="Their email"
                  />
                  <div className="relative">
                    <input
                      className={`${field} pr-11`}
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="A password for them (8+ characters)"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      aria-label="A password for them"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 cursor-pointer ${muted}`}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className={`text-[11px] ${muted}`}>
                    They sign in with this email and password, on the website admin and the iPhone admin. If the email already has an
                    account (for example they sign in with Google), the password is ignored and they keep signing in the way they do now;
                    the iPhone admin then needs a password, which they can set with &ldquo;Forgot password&rdquo; on the website admin.
                  </p>
                </>
              )}
            </div>

            <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${darkMode ? "border-zinc-800" : "border-slate-200"}`}>
              <input type="checkbox" className="mt-0.5 w-4 h-4 accent-[#FF5B00]" checked={form.full} onChange={(e) => setForm({ ...form, full: e.target.checked })} />
              <span>
                <span className={`block text-sm font-black ${strong}`}>Full access</span>
                <span className={`block text-[11px] ${muted}`}>Everything, including adding and removing people here.</span>
              </span>
            </label>

            {!form.full && (
              <div className="space-y-1.5">
                <p className={`text-[11px] font-black uppercase tracking-wide ${muted}`}>What they can use</p>
                {SECTIONS.map((s) => (
                  <label
                    key={s.id}
                    className={`flex items-start gap-3 px-3 py-2.5 rounded-xl cursor-pointer ${darkMode ? "hover:bg-zinc-900" : "hover:bg-slate-50"}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 w-4 h-4 accent-[#FF5B00]"
                      checked={form.permissions.includes(s.id)}
                      onChange={() => toggleSection(s.id)}
                    />
                    <span>
                      <span className={`block text-sm font-bold ${strong}`}>{s.label}</span>
                      <span className={`block text-[11px] ${muted}`}>{s.note}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}

            {formError && <p className="text-sm font-semibold text-red-500">{formError}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setForm(null)} disabled={saving} className={`flex-1 py-3 rounded-xl text-sm font-bold border cursor-pointer ${ghost}`}>
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={!canSave}
                className="flex-1 py-3 rounded-xl text-sm font-black text-white bg-[#FF5B00] hover:bg-[#E04800] disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Saving…" : isNew ? "Add" : "Save"}
              </button>
            </div>
          </div>
        )}
      </AdminSheet>

      {/* Remove */}
      <AdminSheet open={Boolean(removing)} onClose={() => !saving && setRemoving(null)} labelledBy="team-remove-title" darkMode={darkMode}>
        {removing && (
          <div className="px-5 pt-2 pb-5 space-y-4">
            <h3 id="team-remove-title" className={`text-lg font-black ${strong}`}>Remove {removing.name || removing.email}?</h3>
            <p className={`text-sm ${muted}`}>They won&apos;t be able to open the admin any more. Their sign-in account stays, so you can add them again later.</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setRemoving(null)} disabled={saving} className={`flex-1 py-3 rounded-xl text-sm font-bold border cursor-pointer ${ghost}`}>
                Keep
              </button>
              <button
                type="button"
                onClick={remove}
                disabled={saving}
                className="flex-1 py-3 rounded-xl text-sm font-black text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {saving ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        )}
      </AdminSheet>
    </div>
  );
}
