import { useState } from "react";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Kpi, Load, PageHead, Tabs, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fd, fds } from "../../lib.js";

const range = (r) => (r.startDate === r.endDate ? fd(r.startDate) : `${fds(r.startDate)} – ${fd(r.endDate)}`);
const DATE_FIELDS = [
  { k: "startDate", l: "From", t: "date", req: true }, { k: "endDate", l: "To", t: "date", req: true },
  { k: "isHalfDay", l: "Half day", t: "check" }, { k: "halfDayPeriod", l: "Which half", t: "select", opts: [["morning", "Morning"], ["afternoon", "Afternoon"]], show: (v) => v.isHalfDay },
];
const cleanDates = (v) => { if (!v.isHalfDay) delete v.halfDayPeriod; return v; };

function review(ui, path, action, done) {
  ui.confirm({ title: `${action === "approve" ? "Approve" : "Reject"} request?`, input: "Note", required: action === "reject", yes: action === "approve" ? "Approve" : "Reject", onYes: async (reviewNote) => { await api.patch(`${path}/${action}`, { reviewNote }); ui.toast("Done"); done(); } });
}

function RequestTable({ name, rows, ui, base, reload, approvals, type }) {
  return (
    <DataTable name={name} rows={rows} filters={[{ k: "status", l: "Status", opts: ["pending", "approved", "rejected", "cancelled"] }]}
      cols={[
        ...(approvals ? [{ k: "who", l: "Employee", v: (r) => r.requestedBy?.name || "—" }] : []),
        ...(type ? [{ k: "type", l: "Type", v: (r) => (r.isLWP ? "Loss of pay" : r.leaveTypeId?.name || "—") }] : []),
        { k: "startDate", l: "Dates", r: range }, { k: "totalDays", l: "Days", num: true }, { k: "reason", l: "Reason" },
        { k: "status", l: "Status", r: (r) => <Badge s={r.status} /> },
      ]}
      actions={(r) => [
        approvals && r.status === "pending" && { label: "Approve", icon: "check", fn: () => review(ui, `${base}/${r._id}`, "approve", reload) },
        approvals && r.status === "pending" && { label: "Reject", icon: "x", danger: true, fn: () => review(ui, `${base}/${r._id}`, "reject", reload) },
        !approvals && r.status === "pending" && { label: "Cancel request", icon: "x", danger: true, fn: () => ui.run(() => api.del(`${base === "/api/leaves" ? "/api/leaves" : "/api/attendance/wfh"}/request/${r._id}`), "Cancelled", reload) },
      ]} />
  );
}

export function Leave() {
  const ui = useUI();
  const { isMgr, isAdmin, user } = useAuth();
  const member = user.accountType === "member";
  const [tab, setTab] = useState(isMgr ? "requests" : "mine");
  const q = useApi(async () => {
    const [types, my, bal, all, balances] = await Promise.all([
      api.get("/api/leaves/types"), member ? api.get("/api/leaves/my") : null, member ? api.get("/api/leaves/balance") : null,
      isMgr ? api.get("/api/leaves/requests", { limit: 200 }) : null, isMgr ? api.get("/api/leaves/balances").catch(() => null) : null,
    ]);
    return { types: types.leaveTypes, my: my?.requests || [], bal, all: all?.requests || [], balances };
  }, [isMgr, member]);

  const apply = (types) => ui.form({
    title: "Apply for leave",
    fields: [{ k: "isLWP", l: "Apply as loss of pay", t: "check", s2: true }, { k: "leaveTypeId", l: "Leave type", t: "select", req: true, s2: true, opts: types.filter((t) => t.isActive !== false).map((t) => [t._id, t.name]), show: (v) => !v.isLWP }, ...DATE_FIELDS, { k: "reason", l: "Reason", t: "textarea", req: true }],
    onSave: async (v) => { if (v.isLWP) delete v.leaveTypeId; await api.post("/api/leaves/request", cleanDates(v)); ui.toast("Leave requested"); q.reload(); },
  });
  const typeForm = (t) => ui.form({
    title: t ? "Edit leave type" : "New leave type", values: t || {},
    fields: [{ k: "name", l: "Name", req: true }, { k: "daysPerYear", l: "Days per year", t: "number", req: true, min: 0 }, { k: "creditMode", l: "Credit", t: "select", opts: ["yearly", "monthly", "flexi"], def: "yearly" }, { k: "color", l: "Colour", t: "color", def: "#4f46e5" }, { k: "allowRollover", l: "Carry forward unused days", t: "check" }, { k: "description", l: "Description", t: "textarea" }],
    onSave: async (v) => { if (t) await api.put(`/api/leaves/types/${t._id}`, v); else await api.post("/api/leaves/types", v); ui.toast("Saved"); q.reload(); },
  });
  const adjust = (d) => ui.form({
    title: "Adjust leave balance",
    fields: [{ k: "teamMemberId", l: "Employee", t: "select", req: true, opts: d.balances.members.map((m) => [m.member._id, m.member.name]) }, { k: "leaveTypeId", l: "Leave type", t: "select", req: true, opts: d.types.map((t) => [t._id, t.name]) }, { k: "days", l: "Days (+ add, − remove)", t: "number", req: true }, { k: "year", l: "Year", t: "number", def: new Date().getFullYear() }, { k: "note", l: "Note", t: "textarea" }],
    onSave: async (v) => { await api.post("/api/leaves/adjust", v); ui.toast("Balance adjusted"); q.reload(); },
  });

  const tabs = [isMgr && ["requests", "Requests"], member && ["mine", "My leave"], isMgr && ["balances", "Balances"], ["types", "Leave types"]].filter(Boolean);
  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Leave" sub="Requests, balances and policy">
          {member ? <Btn kind="p" icon="plus" onClick={() => apply(d.types)}>Apply leave</Btn> : null}
          {tab === "types" && isAdmin ? <Btn icon="plus" onClick={() => typeForm()}>New type</Btn> : null}
          {tab === "balances" && isAdmin && d.balances ? <Btn icon="edit" onClick={() => adjust(d)}>Adjust</Btn> : null}
        </PageHead>
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
        {tab === "requests" ? <RequestTable name="leave-requests" rows={d.all} ui={ui} base="/api/leaves" reload={q.reload} approvals type /> : null}
        {tab === "mine" ? (
          <>
            <div className="kpis">{d.bal?.balances.map((b) => <Kpi key={b.leaveType._id} label={b.leaveType.name} value={b.remaining} sub={`${b.used} used · ${b.pending} pending of ${b.allocated + b.carriedOver}`} icon="cal" />)}</div>
            <RequestTable name="my-leave" rows={d.my} ui={ui} base="/api/leaves" reload={q.reload} type />
          </>
        ) : null}
        {tab === "balances" ? (d.balances ? <DataTable name="balances" rows={d.balances.members.map((m) => ({ ...m, _id: m.member._id, name: m.member.name }))}
          cols={[{ k: "name", l: "Employee" }, ...d.balances.leaveTypes.map((t) => ({ k: t._id, l: t.name, num: true, v: (m) => m.balances.find((b) => b.leaveTypeId === t._id)?.remaining ?? "—" }))]} /> : <Card><Empty text="Balances are not available" /></Card>) : null}
        {tab === "types" ? <DataTable name="leave-types" rows={d.types} cols={[{ k: "name", l: "Name" }, { k: "daysPerYear", l: "Days / year", num: true }, { k: "creditMode", l: "Credit" }, { k: "allowRollover", l: "Carry forward", v: (t) => (t.allowRollover ? "Yes" : "No") }, { k: "isActive", l: "Status", r: (t) => <Badge s={t.isActive === false ? "Inactive" : "Active"} /> }]}
          actions={isAdmin ? (t) => [{ label: "Edit", icon: "edit", fn: () => typeForm(t) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete leave type?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/leaves/types/${t._id}`); q.reload(); } }) }] : undefined} /> : null}
      </>
    )}</Load>
  );
}

export function Wfh() {
  const ui = useUI();
  const { isMgr, isAdmin, user } = useAuth();
  const member = user.accountType === "member";
  const [tab, setTab] = useState(isMgr ? "requests" : "mine");
  const q = useApi(async () => {
    const [my, all, settings, team] = await Promise.all([member ? api.get("/api/attendance/wfh/my") : null, isMgr ? api.get("/api/attendance/wfh/requests", { limit: 200 }) : null, isMgr ? api.get("/api/attendance/wfh/settings").catch(() => null) : null, isMgr ? api.get("/api/employees", { limit: 500 }).catch(() => null) : null]);
    return { my: my?.requests || [], all: all?.requests || [], settings: settings?.wfhSettings, employees: team?.employees || [] };
  }, [isMgr, member]);
  const request = () => ui.form({ title: "Request work from home", fields: [...DATE_FIELDS, { k: "reason", l: "Reason", t: "textarea", req: true }], onSave: async (v) => { await api.post("/api/attendance/wfh/request", cleanDates(v)); ui.toast("Requested"); q.reload(); } });
  const assign = (emps) => ui.form({ title: "Assign work from home", fields: [{ k: "memberIds", l: "Employees", t: "multi", req: true, s2: true, opts: emps.map((e) => [e._id, e.name]) }, ...DATE_FIELDS.slice(0, 2), { k: "reason", l: "Reason", t: "textarea", req: true }], onSave: async (v) => { await api.post("/api/attendance/wfh/assign", v); ui.toast("Assigned"); q.reload(); } });
  const settings = (s) => ui.form({ title: "WFH settings", values: s || {}, fields: [{ k: "enabled", l: "Allow work from home requests", t: "check", s2: true }, { k: "maxDaysPerRequest", l: "Max days per request", t: "number", req: true, min: 1 }], onSave: async (v) => { await api.put("/api/attendance/wfh/settings", v); ui.toast("Saved"); q.reload(); } });
  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Work From Home" sub="Remote work requests">
          {member ? <Btn kind="p" icon="plus" onClick={request}>Request WFH</Btn> : null}
          {isMgr ? <Btn icon="uplus" onClick={() => assign(d.employees)}>Assign</Btn> : null}
          {isAdmin ? <Btn icon="gear" onClick={() => settings(d.settings)}>Settings</Btn> : null}
        </PageHead>
        {isMgr && member ? <Tabs value={tab} onChange={setTab} tabs={[["requests", "Requests"], ["mine", "Mine"]]} /> : null}
        {tab === "requests" && isMgr ? <RequestTable name="wfh" rows={d.all} ui={ui} base="/api/attendance/wfh" reload={q.reload} approvals /> : <RequestTable name="my-wfh" rows={d.my} ui={ui} base="/api/attendance/wfh" reload={q.reload} />}
      </>
    )}</Load>
  );
}
