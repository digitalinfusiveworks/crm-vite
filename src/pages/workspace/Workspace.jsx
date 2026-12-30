import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, token } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Load, PageHead, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { cap, personParts, rel } from "../../lib.js";

export function Team() {
  const ui = useUI();
  const { isAdmin } = useAuth();
  const { options } = usePeople();
  const q = useApi(async () => {
    const [team, roles] = await Promise.all([api.get("/api/team"), api.get("/api/roles")]);
    return { ...team, roles: roles.roles };
  }, []);
  const invite = (roles) => ui.form({
    title: "Invite user",
    fields: [
      { k: "name", l: "Full name", req: true }, { k: "email", l: "Email", t: "email", req: true },
      { k: "role", l: "Role", t: "select", req: true, opts: roles.map((r) => [r._id, r.name]) },
      { k: "manager", l: "Reporting manager", t: "select", opts: options },
      { k: "credentialType", l: "Access", t: "select", req: true, opts: [["link", "Email a setup link"], ["password", "Set a temporary password"]], def: "link" },
      { k: "tempPassword", l: "Temporary password", t: "password", req: true, hint: "8+ characters with a letter and a number", show: (v) => v.credentialType === "password" },
    ],
    onSave: async ({ manager, ...v }) => {
      const r = await api.post("/api/team/invite", { ...v, accessType: "role", ...personParts(manager, "reportingManager", "reportingManagerModel") });
      ui.toast(r.access?.message || "User invited"); q.reload();
    },
  });
  const edit = (m, roles) => ui.form({
    title: "Edit user", sub: m.email,
    fields: [{ k: "name", l: "Full name", req: true }, { k: "role", l: "Role", t: "select", req: true, opts: roles.map((r) => [r._id, r.name]) }, { k: "manager", l: "Reporting manager", t: "select", opts: options.filter(([v]) => !v.endsWith(m._id)), s2: true }],
    values: { name: m.name, role: m.role?._id, manager: m.reportingManager ? `${m.reportingManagerModel}:${m.reportingManager._id || m.reportingManager}` : "" },
    onSave: async ({ manager, ...v }) => { await api.put(`/api/team/${m._id}`, { ...v, ...personParts(manager, "reportingManager", "reportingManagerModel") }); ui.toast("Saved"); q.reload(); },
  });
  const status = (m, action) => ui.confirm({ title: `${cap(action)} ${m.name}?`, yes: cap(action), danger: action !== "activate", onYes: async () => { await api.patch(`/api/team/${m._id}/${action}`); ui.toast("Updated"); q.reload(); } });
  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Users" sub={`${d.members.length} members · owner: ${d.owner?.name}`}>{isAdmin ? <Btn kind="p" icon="uplus" onClick={() => invite(d.roles)}>Invite user</Btn> : null}</PageHead>
        <DataTable name="users" rows={d.members} filters={[{ k: "status", l: "Status", opts: [...new Set(d.members.map((m) => m.status))] }]}
          cols={[{ k: "name", l: "User", r: (m) => <Who name={m.name} sub={m.email} /> }, { k: "role", l: "Role", v: (m) => m.role?.name || "—" }, { k: "status", l: "Status", r: (m) => <Badge s={m.status} /> }]}
          actions={isAdmin ? (m) => [
            { label: "Edit", icon: "edit", fn: () => edit(m, d.roles) },
            m.status === "active" ? { label: "Suspend", icon: "pause", fn: () => status(m, "suspend") } : { label: "Activate", icon: "play", fn: () => status(m, "activate") },
            { label: "Archive", icon: "folder", fn: () => status(m, "archive") },
            { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: `Delete ${m.name}?`, danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/team/${m._id}`); q.reload(); } }) },
          ] : undefined} />
      </>
    )}</Load>
  );
}

export function Teams() {
  const ui = useUI();
  const { isAdmin } = useAuth();
  const q = useApi(async () => {
    const [t, e] = await Promise.all([api.get("/api/employees/teams"), api.get("/api/employees", { limit: 500 })]);
    return { teams: t.teams, employees: e.employees };
  }, []);
  const edit = (t) => ui.form({ title: t ? "Edit team" : "New team", values: t || {}, fields: [{ k: "name", l: "Team name", req: true, s2: true }, { k: "description", l: "Description", t: "textarea" }], onSave: async (v) => { if (t) await api.put(`/api/employees/teams/${t._id}`, v); else await api.post("/api/employees/teams", v); ui.toast("Saved"); q.reload(); } });
  return (
    <Load q={q}>{({ teams, employees }) => (
      <>
        <PageHead title="Teams" sub="Groups of employees used for targets and reporting">{isAdmin ? <Btn kind="p" icon="plus" onClick={() => edit()}>New team</Btn> : null}</PageHead>
        {teams.length ? <div className="grid g3">{teams.map((t) => {
          const members = employees.filter((e) => e.teams?.some((x) => (x._id || x) === t._id));
          return (
            <Card key={t._id} title={t.name} sub={`${members.length} members`} np acts={isAdmin ? <div className="row">
              <Btn kind="sm" icon="uplus" onClick={() => ui.form({ title: "Add to " + t.name, fields: [{ k: "memberIds", l: "Employees", t: "multi", req: true, s2: true, opts: employees.filter((e) => !members.includes(e)).map((e) => [e._id, e.name]) }], onSave: async (v) => { await api.post(`/api/employees/teams/${t._id}/members`, v); q.reload(); } })} />
              <Btn kind="sm" icon="edit" onClick={() => edit(t)} />
              <Btn kind="sm d" icon="trash" onClick={() => ui.confirm({ title: "Delete team?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/employees/teams/${t._id}`); q.reload(); } })} />
            </div> : null}>
              {members.length ? <div className="list">{members.map((m) => <div className="li" key={m._id}><Who name={m.name} sub={m.email} />{isAdmin ? <><span className="sp" /><Btn kind="sm" icon="x" onClick={() => ui.run(() => api.del(`/api/employees/teams/${t._id}/members/${m._id}`), "Removed", q.reload)} /></> : null}</div>)}</div> : <Empty text="No members yet" />}
            </Card>
          );
        })}</div> : <Card><Empty text="No teams yet" icon="users" /></Card>}
      </>
    )}</Load>
  );
}

const ACTIONS = ["read", "write", "update", "delete"];
const CRM_HRMS = /lead|deal|pipeline|crm|client|contact|sales|target|field|form|appointment|popup|hr|employee|onboard|recruit|perform|attendance|leave|wfh|holiday|shift|payroll|payslip|polic|user|team|role|setting/i;

export function Roles() {
  const ui = useUI();
  const { isAdmin } = useAuth();
  const q = useApi(async () => {
    const [r, m] = await Promise.all([api.get("/api/roles"), api.get("/api/modules")]);
    return { roles: r.roles, modules: m.modules.filter((x) => x.isActive && CRM_HRMS.test(x.key)) };
  }, []);
  const edit = (modules, role) => {
    const granted = Object.fromEntries((role?.permissions || []).map((p) => [p.module, p.permission]));
    ui.form({
      title: role ? "Edit role" : "New role", size: "lg",
      fields: [
        { k: "name", l: "Role name", req: true }, { k: "accessLevel", l: "Access level", t: "select", req: true, opts: ["Admin", "Manager", "Executive"], def: "Executive" },
        { k: "description", l: "Description", t: "textarea" },
        ...modules.map((m) => ({ k: "m_" + m.key, l: m.label, t: "multi", s2: true, opts: ACTIONS.map((a) => [a, cap(a)]) })),
      ],
      values: role ? { ...role, ...Object.fromEntries(modules.map((m) => ["m_" + m.key, ACTIONS.filter((a) => granted[m.key]?.[a])])) } : {},
      onSave: async (v) => {
        // keep grants for modules this app doesn't show
        const hidden = (role?.permissions || []).filter((p) => !modules.some((m) => m.key === p.module));
        const shown = modules.map((m) => ({ module: m.key, permission: Object.fromEntries(ACTIONS.map((a) => [a, (v["m_" + m.key] || []).includes(a)])) })).filter((p) => Object.values(p.permission).some(Boolean));
        const body = { name: v.name, description: v.description || "", accessLevel: v.accessLevel, permissions: [...hidden, ...shown] };
        if (role) await api.put(`/api/roles/${role._id}`, body); else await api.post("/api/roles", body);
        ui.toast("Role saved"); q.reload();
      },
    });
  };
  return (
    <Load q={q}>{({ roles, modules }) => (
      <>
        <PageHead title="Roles & Permissions" sub="Control what each role can see and do">{isAdmin ? <Btn kind="p" icon="plus" onClick={() => edit(modules)}>New role</Btn> : null}</PageHead>
        <DataTable name="roles" rows={roles} cols={[{ k: "name", l: "Role" }, { k: "accessLevel", l: "Access level" }, { k: "description", l: "Description" }, { k: "count", l: "Modules", num: true, v: (r) => r.permissions?.length || 0 }]}
          actions={isAdmin ? (r) => [{ label: "Edit", icon: "edit", fn: () => edit(modules, r) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete role?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/roles/${r._id}`); q.reload(); } }) }] : undefined} />
      </>
    )}</Load>
  );
}

export function Notifications() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/notifications", { limit: 100 }), []);
  return (
    <>
      <PageHead title="Notifications"><Btn icon="check" onClick={() => ui.run(() => api.put("/api/notifications/read-all"), "All marked read", q.reload)}>Mark all read</Btn></PageHead>
      <Load q={q}>{({ notifications }) => (
        <Card np>{notifications.length ? <div className="list">{notifications.map((n) => (
          <div className="li cl" key={n._id} onClick={() => !n.isRead && ui.run(() => api.put(`/api/notifications/${n._id}/read`), null, q.reload)}>
            <div className="x"><b style={{ fontWeight: n.isRead || n.read ? 400 : 600 }}>{n.title}</b><span>{n.message}</span></div>
            <span className="muted">{rel(n.createdAt)}</span>
          </div>
        ))}</div> : <Empty text="You're all caught up" icon="bell" />}</Card>
      )}</Load>
    </>
  );
}

export function Settings() {
  const ui = useUI();
  const { user, refresh, isOwner } = useAuth();
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const att = user.attendanceSettings || {};
  if (!isOwner) return <><PageHead title="Settings" /><Card><Empty text="Only the workspace owner can change workspace settings." icon="lock" /></Card></>;
  const company = () => ui.form({
    title: "Company", values: { companyName: user.company?.name, ...user.company },
    fields: [{ k: "companyName", l: "Company name", req: true, s2: true }, { k: "industry", l: "Industry", req: true }, { k: "size", l: "Company size", t: "select", req: true, opts: ["1-10", "11-50", "51-200", "201+"] }, { k: "website", l: "Website", s2: true }],
    onSave: async (v) => { await api.post("/api/auth/profile/company", v); await refresh(); ui.toast("Saved"); },
  });
  const attendance = () => ui.form({
    title: "Attendance rules", values: { ...att, weeklyOffDays: (att.weeklyOffDays || []).map(String) },
    fields: [{ k: "dailyRequiredHours", l: "Required hours a day", t: "number", req: true, min: 1, max: 24 }, { k: "minimumPresentHours", l: "Minimum for present", t: "number", req: true, min: 0, max: 24 }, { k: "minimumHalfDayHours", l: "Minimum for half day", t: "number", req: true, min: 0, max: 24 }, { k: "weeklyOffDays", l: "Weekly off", t: "multi", s2: true, opts: days.map((d, i) => [String(i), d]) }],
    onSave: async (v) => { await api.put("/api/auth/settings/attendance", { ...v, weeklyOffDays: (v.weeklyOffDays || []).map(Number) }); await refresh(); ui.toast("Saved"); },
  });
  return (
    <>
      <PageHead title="Settings" sub="Workspace configuration" />
      <div className="grid g2">
        <Card title="Company" acts={<Btn kind="sm" icon="edit" onClick={company}>Edit</Btn>}><dl className="dl"><dt>Name</dt><dd>{user.company?.name || "—"}</dd><dt>Industry</dt><dd>{user.company?.industry || "—"}</dd><dt>Size</dt><dd>{user.company?.size || "—"}</dd><dt>Website</dt><dd>{user.company?.website || "—"}</dd></dl></Card>
        <Card title="Attendance rules" acts={<Btn kind="sm" icon="edit" onClick={attendance}>Edit</Btn>}><dl className="dl"><dt>Required hours</dt><dd>{att.dailyRequiredHours ?? "—"}</dd><dt>Present after</dt><dd>{att.minimumPresentHours ?? "—"} h</dd><dt>Half day after</dt><dd>{att.minimumHalfDayHours ?? "—"} h</dd><dt>Weekly off</dt><dd>{(att.weeklyOffDays || []).map((d) => days[d]).join(", ") || "—"}</dd></dl></Card>
        <Card title="Currency"><select className="in" value={user.currency || "INR"} onChange={(e) => ui.run(() => api.put("/api/auth/settings/currency", { currency: e.target.value }), "Currency updated", refresh)}>{["INR", "USD", "EUR", "GBP", "AED"].map((c) => <option key={c}>{c}</option>)}</select></Card>
      </div>
    </>
  );
}

export function Profile() {
  const ui = useUI();
  const nav = useNavigate();
  const { user, refresh, roleLabel, signIn } = useAuth();
  const [tab, setTab] = useState("profile");
  const edit = () => ui.form({
    title: "Edit profile", values: { countryIso: "IN", ...user },
    fields: [{ k: "name", l: "Full name", req: true }, { k: "jobTitle", l: "Job title", req: true }, { k: "phone", l: "Phone", t: "tel", req: true }, { k: "countryIso", l: "Country (ISO)", req: true }],
    onSave: async (v) => { await api.put("/api/auth/profile", v); await refresh(); ui.toast("Profile updated"); },
  });
  const password = () => ui.form({
    title: "Change password",
    fields: [{ k: "currentPassword", l: "Current password", t: "password", req: true, s2: true }, { k: "newPassword", l: "New password", t: "password", req: true, s2: true, hint: "8+ characters with a letter and a number" }],
    onSave: async (v) => { const r = await api.post("/api/auth/change-password", v); if (r.token) await signIn(r.token); else token.set(null); ui.toast("Password changed"); nav("/welcome"); },
  });
  const forced = user.firstLogin || user.passwordChangeRequired;
  return (
    <>
      <PageHead title="My Profile" sub={user.email} />
      {forced && user.accountType === "member" ? <div className="banner"><span>You're using a temporary password. Change it to continue.</span></div> : null}
      <Tabs value={tab} onChange={setTab} tabs={[["profile", "Profile"], ["security", "Security"]]} />
      {tab === "profile" ? (
        <Card title={user.name} sub={roleLabel} acts={user.accountType === "owner" ? <Btn kind="sm" icon="edit" onClick={edit}>Edit</Btn> : null}>
          <dl className="dl"><dt>Email</dt><dd>{user.email}</dd><dt>Job title</dt><dd>{user.jobTitle || "—"}</dd><dt>Phone</dt><dd>{user.phone || "—"}</dd><dt>Company</dt><dd>{user.companyName || user.company?.name || "—"}</dd></dl>
        </Card>
      ) : <Card title="Password"><Btn icon="lock" onClick={password}>Change password</Btn></Card>}
    </>
  );
}
