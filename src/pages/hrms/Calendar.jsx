import { useState } from "react";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Load, Menu, PageHead, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fd, iso } from "../../lib.js";

export function Holidays() {
  const ui = useUI();
  const { isAdmin } = useAuth();
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useApi(() => api.get("/api/holidays", { year }), [year]);
  const edit = (h) => ui.form({
    title: h ? "Edit holiday" : "Add holiday", values: h ? { ...h, date: iso(h.date) } : {},
    fields: [{ k: "name", l: "Name", req: true }, { k: "date", l: "Date", t: "date", req: true }, { k: "type", l: "Type", t: "select", req: true, opts: [["gazetted", "Gazetted"], ["flexi", "Flexi"]], def: "gazetted" }, { k: "description", l: "Description", t: "textarea" }],
    onSave: async (v) => { if (h) await api.put(`/api/holidays/${h._id}`, v); else await api.post("/api/holidays", v); ui.toast("Saved"); q.reload(); },
  });
  return (
    <>
      <PageHead title="Holidays" sub={`Holiday calendar ${year}`}>
        <select className="in" style={{ width: 110 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>{[-1, 0, 1, 2].map((d) => { const y = new Date().getFullYear() + d; return <option key={y}>{y}</option>; })}</select>
        {isAdmin ? <Btn kind="p" icon="plus" onClick={() => edit()}>Add holiday</Btn> : null}
      </PageHead>
      <Load q={q}>{({ holidays }) => <DataTable key={year} name="holidays" rows={holidays} emptyText="No holidays added for this year"
        cols={[{ k: "date", l: "Date", r: (h) => fd(h.date) }, { k: "weekday", l: "Day" }, { k: "name", l: "Holiday" }, { k: "type", l: "Type", r: (h) => <Badge s={h.type} /> }]}
        actions={isAdmin ? (h) => [{ label: "Edit", icon: "edit", fn: () => edit(h) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete holiday?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/holidays/${h._id}`); q.reload(); } }) }] : undefined} />}</Load>
    </>
  );
}

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function Shifts() {
  const ui = useUI();
  const { isAdmin } = useAuth();
  const q = useApi(() => api.get("/api/shifts"), []);
  const edit = (s) => ui.form({
    title: s ? "Edit shift" : "New shift", values: s ? { ...s, workDays: s.workDays.map(String) } : {},
    fields: [{ k: "name", l: "Name", req: true, s2: true }, { k: "startTime", l: "Start", t: "time", req: true }, { k: "endTime", l: "End", t: "time", req: true }, { k: "gracePeriodMinutes", l: "Grace period (minutes)", t: "number", def: 15, min: 0 }, { k: "workDays", l: "Work days", t: "multi", req: true, s2: true, opts: WD.map((d, i) => [String(i), d]), def: ["1", "2", "3", "4", "5"] }, { k: "isDefault", l: "Use as default shift", t: "check", s2: true }],
    onSave: async (v) => { const body = { ...v, workDays: v.workDays.map(Number) }; if (s) await api.put(`/api/shifts/${s._id}`, body); else await api.post("/api/shifts", body); ui.toast("Saved"); q.reload(); },
  });
  return (
    <>
      <PageHead title="Shifts" sub="Working hours and grace periods">{isAdmin ? <Btn kind="p" icon="plus" onClick={() => edit()}>New shift</Btn> : null}</PageHead>
      <Load q={q}>{({ shifts }) => shifts.length ? <div className="grid g3">{shifts.map((s) => (
        <Card key={s._id} title={s.name} acts={<div className="row">{s.isDefault ? <Badge s="Default" tone="info" /> : null}{isAdmin ? <Menu items={[{ label: "Edit", icon: "edit", fn: () => edit(s) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete shift?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/shifts/${s._id}`); q.reload(); } }) }]} /> : null}</div>}>
          <h2 style={{ margin: "0 0 6px" }}>{s.startTime} – {s.endTime}</h2>
          <div className="muted">{s.workDays.map((d) => WD[d]).join(", ")} · {s.gracePeriodMinutes} min grace</div>
        </Card>
      ))}</div> : <Card><Empty text="No shifts yet" icon="clock" /></Card>}</Load>
    </>
  );
}

export function Policies() {
  const ui = useUI();
  const q = useApi(async () => {
    const [r, c] = await Promise.all([api.get("/api/policies"), api.get("/api/policies/categories").catch(() => ({ categories: [] }))]);
    return { r, categories: c.categories };
  }, []);
  const edit = (p, categories) => ui.form({
    title: p ? "Edit policy" : "New policy", size: "lg", values: p || {},
    fields: [{ k: "title", l: "Title", req: true }, { k: "category", l: "Category", t: "select", req: true, opts: categories }, { k: "content", l: "Content", t: "textarea", req: true }, ...(p ? [{ k: "isActive", l: "Active", t: "check" }] : [])],
    onSave: async (v) => { if (p) await api.put(`/api/policies/${p._id}`, v); else await api.post("/api/policies", v); ui.toast("Policy saved"); q.reload(); },
  });
  const who = async (p) => {
    const r = await api.get(`/api/policies/${p._id}/acknowledgments`);
    const rows = r.acknowledgments || r.members || [];
    ui.confirm({ title: `Acknowledgments — ${p.title}`, text: rows.length ? rows.map((a) => `${a.name || a.teamMemberId?.name || a.member?.name}${a.acknowledged === false ? " (pending)" : ""}`).join(", ") : "No one has acknowledged yet.", yes: "Close", onYes: () => {} });
  };
  return (
    <Load q={q}>{({ r, categories }) => {
      const admin = Array.isArray(r.policies);
      return (
        <>
          <PageHead title="Policies" sub="Company policies and acknowledgments">{admin ? <Btn kind="p" icon="plus" onClick={() => edit(null, categories)}>New policy</Btn> : null}</PageHead>
          {admin ? <DataTable name="policies" rows={r.policies} filters={[{ k: "category", l: "Category", opts: categories }]}
            cols={[{ k: "title", l: "Policy" }, { k: "category", l: "Category" }, { k: "version", l: "Version", num: true }, { k: "ack", l: "Acknowledged", v: (p) => `${p.acknowledgedCount}/${p.totalMembers}` }, { k: "isActive", l: "Status", r: (p) => <Badge s={p.isActive ? "Active" : "Inactive"} /> }]}
            actions={(p) => [{ label: "Edit", icon: "edit", fn: () => edit(p, categories) }, { label: "Acknowledgments", icon: "users", fn: () => ui.run(() => who(p)) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete policy?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/policies/${p._id}`); q.reload(); } }) }]} />
            : (r.categories?.length ? r.categories.map((c) => (
              <div key={c.category} className="mb"><h3>{c.category}</h3>{(c.policies || c.items || []).map((p) => (
                <Card key={p._id} className="mb" title={p.title} acts={p.acknowledged ? <Badge s="Acknowledged" tone="ok" /> : <Btn kind="sm p" onClick={() => ui.run(() => api.post(`/api/policies/${p._id}/acknowledge`), "Acknowledged", q.reload)}>Acknowledge</Btn>}>
                  <div style={{ whiteSpace: "pre-wrap" }}>{p.content}</div>
                </Card>
              ))}</div>
            )) : <Card><Empty text="No policies published" icon="book" /></Card>)}
        </>
      );
    }}</Load>
  );
}
