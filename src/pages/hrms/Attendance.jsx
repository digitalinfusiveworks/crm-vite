import { useState } from "react";
import { api } from "../../api/client.js";
import { punch } from "../../api/geo.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Kpi, Load, PageHead, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fd, fdt, ft, iso, isoDT, monthL } from "../../lib.js";
import { useEffect } from "react";

const DAY = { present: "Present", half_day: "Half day", short_hours_absent: "Short hours", pending: "In progress", absent: "Absent" };

function Mine() {
  const ui = useUI();
  const [m, setM] = useState(iso(new Date()).slice(0, 7));
  const q = useApi(async () => {
    const [today, my, mine] = await Promise.all([api.get("/api/attendance/today"), api.get("/api/attendance/my", { month: m }), api.get("/api/attendance/corrections/mine").catch(() => ({ corrections: [] }))]);
    return { today: today.attendance, my, corrections: mine.corrections || [] };
  }, [m]);
  useEffect(() => {
    window.addEventListener("attendance:changed", q.reload);
    return () => window.removeEventListener("attendance:changed", q.reload);
  }, [q.reload]);
  const act = (kind) => ui.run(async () => { await punch(kind); window.dispatchEvent(new Event("attendance:changed")); }, kind === "checkin" ? "Checked in" : "Checked out");
  const correct = (r) => ui.form({
    title: "Request correction", sub: fd(r.date),
    fields: [{ k: "proposedCheckIn", l: "Check in", t: "datetime", req: true }, { k: "proposedCheckOut", l: "Check out", t: "datetime", req: true }, { k: "reason", l: "Reason", t: "textarea", req: true }],
    values: { proposedCheckIn: r.checkIn ? isoDT(r.checkIn) : "", proposedCheckOut: r.checkOut ? isoDT(r.checkOut) : "" },
    onSave: async (v) => { await api.post(`/api/attendance/${r._id}/correction`, v); ui.toast("Correction requested"); q.reload(); },
  });
  return (
    <Load q={q}>{({ today, my, corrections }) => (
      <>
        <Card className="mb" title="Today" sub={fd(new Date())}>
          <div className="row w">
            <div>Check in <b>{today?.checkIn ? ft(today.checkIn) : "—"}</b></div><div style={{ marginLeft: 16 }}>Check out <b>{today?.checkOut ? ft(today.checkOut) : "—"}</b></div><span className="sp" />
            {!today?.checkIn ? <Btn kind="p" icon="login" onClick={() => act("checkin")}>Check in</Btn> : !today.checkOut ? <Btn kind="p" icon="out" onClick={() => act("checkout")}>Check out</Btn> : <Badge s="Done" tone="ok" />}
          </div>
        </Card>
        <div className="row mb"><span className="sp" /><input type="month" className="in" style={{ width: 170 }} value={m} onChange={(e) => e.target.value && setM(e.target.value)} /></div>
        <div className="kpis">
          <Kpi label="Present days" value={my.summary.present} sub={monthL(m)} icon="checkc" /><Kpi label="Late marks" value={my.summary.late} icon="alert" />
          <Kpi label="Half days" value={my.summary.dayStatusCounts?.halfDay || 0} icon="clock" /><Kpi label="Hours worked" value={my.summary.totalHoursLabel} icon="trend" />
        </div>
        <DataTable name="my-attendance" rows={my.records}
          cols={[
            { k: "date", l: "Date", r: (r) => fd(r.date) }, { k: "checkIn", l: "In", r: (r) => ft(r.checkIn) }, { k: "checkOut", l: "Out", r: (r) => ft(r.checkOut) },
            { k: "hoursWorkedLabel", l: "Hours" }, { k: "dayStatus", l: "Day", r: (r) => <Badge s={DAY[r.dayStatus] || r.dayStatus} /> }, { k: "isLate", l: "Late", v: (r) => (r.isLate ? "Late" : "On time") },
          ]}
          actions={(r) => [r.correctionStatus !== "pending" && { label: "Request correction", icon: "edit", fn: () => correct(r) }]} />
        {corrections.length ? <Card className="mt" title="My correction requests" np><div className="list">{corrections.map((c) => <div className="li" key={c._id}><div className="x"><b>{fdt(c.proposedCheckIn)} – {ft(c.proposedCheckOut)}</b><span>{c.reason}{c.reviewNote ? " · " + c.reviewNote : ""}</span></div><Badge s={c.status} /></div>)}</div></Card> : null}
      </>
    )}</Load>
  );
}

function Team() {
  const [date, setDate] = useState(iso(new Date()));
  const q = useApi(() => api.get("/api/attendance/team", { date }), [date]);
  return (
    <Load q={q}>{(d) => {
      const person = (x) => x.teamMemberId || x.member || x;
      const rows = [
        ...d.records.map((r) => ({ ...r, name: person(r).name, state: r.isLate ? "Late" : "Present" })),
        ...(d.absentMembers || []).map((m) => ({ _id: m._id, name: person(m).name, state: "Absent" })),
        ...(d.onLeaveMembers || []).map((m) => ({ _id: m._id + "l", name: person(m).name, state: "On leave" })),
        ...(d.offDutyMembers || []).map((m) => ({ _id: m._id + "o", name: person(m).name, state: "Off duty" })),
      ];
      return (
        <>
          <div className="row mb">{d.holiday ? <Badge s={d.holiday.name || "Holiday"} tone="info" /> : null}<span className="sp" /><input type="date" className="in" style={{ width: 170 }} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
          <div className="kpis">
            <Kpi label="Present" value={d.summary.present} sub={`of ${d.summary.total}`} icon="checkc" /><Kpi label="Late" value={d.summary.late} icon="alert" />
            <Kpi label="Absent" value={d.summary.absent} icon="x" /><Kpi label="On leave" value={d.summary.onLeave} icon="cal" />
          </div>
          <DataTable key={date} name="team-attendance" rows={rows} filters={[{ k: "state", l: "Status", opts: ["Present", "Late", "Absent", "On leave", "Off duty"] }]}
            cols={[{ k: "name", l: "Employee", r: (r) => <Who name={r.name} /> }, { k: "state", l: "Status", r: (r) => <Badge s={r.state} /> }, { k: "checkIn", l: "In", r: (r) => ft(r.checkIn) }, { k: "checkOut", l: "Out", r: (r) => ft(r.checkOut) }]} />
        </>
      );
    }}</Load>
  );
}

function Corrections() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/attendance/corrections/pending"), []);
  const review = (c, action) => ui.confirm({ title: `${action === "approve" ? "Approve" : "Reject"} correction?`, input: "Note", required: action === "reject", yes: "Confirm", onYes: async (reviewNote) => { await api.patch(`/api/attendance/corrections/${c._id}/${action}`, { reviewNote }); ui.toast("Done"); q.reload(); } });
  return (
    <Load q={q}>{({ corrections }) => (
      <Card np>{corrections.length ? <div className="list">{corrections.map((c) => (
        <div className="li" key={c._id}><div className="x"><b>{c.requestedBy?.name || c.teamMemberId?.name}</b><span>{fdt(c.proposedCheckIn)} – {ft(c.proposedCheckOut)} · {c.reason}</span></div>
          <Btn kind="sm p" onClick={() => review(c, "approve")}>Approve</Btn><Btn kind="sm" onClick={() => review(c, "reject")}>Reject</Btn></div>
      ))}</div> : <Empty text="No pending corrections" icon="checkc" />}</Card>
    )}</Load>
  );
}

export default function Attendance() {
  const { isMgr, user } = useAuth();
  const member = user.accountType === "member";
  const [tab, setTab] = useState(isMgr ? "team" : "mine");
  const tabs = [isMgr && ["team", "Team"], member && ["mine", "My attendance"], isMgr && ["corr", "Corrections"]].filter(Boolean);
  return (
    <>
      <PageHead title="Attendance" sub="Check-ins, hours and corrections" />
      {tabs.length > 1 ? <Tabs value={tab} onChange={setTab} tabs={tabs} /> : null}
      {tab === "team" ? <Team /> : tab === "corr" ? <Corrections /> : <Mine />}
    </>
  );
}
