import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Icon, Load, Menu, PageHead, Seg, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { Kanban, SER } from "../../components/charts.jsx";
import { fdt, money, moneyK, personParts, rel, sum } from "../../lib.js";
import { LEAD_SOURCES, LEAD_STATUSES, TEMPS, followUpForm, leadForm, personValue } from "./shared.jsx";

/** Simple CSV reader for the import drawer (handles quoted values). */
function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (cur || row.length) { row.push(cur); rows.push(row); row = []; cur = ""; } }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head = [], ...body] = rows;
  const keys = head.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])));
}

export function Leads() {
  const ui = useUI();
  const nav = useNavigate();
  const { isMgr, can } = useAuth();
  const { options } = usePeople();
  const [view, setView] = useState("list");
  const q = useApi(() => api.get("/api/leads", { limit: 500 }), []);

  const importCsv = () => ui.form({
    title: "Import leads", saveLabel: "Import",
    fields: [{ k: "file", l: "CSV file (columns: name, email, phone, company, source, value)", t: "file", accept: ".csv", req: true, s2: true }],
    onSave: async ({ file }) => {
      const leads = parseCsv(await file.text()).map((r) => ({ ...r, value: r.value ? Number(r.value) : undefined })).filter((r) => r.name);
      if (!leads.length) throw new Error("No rows with a name column were found");
      const r = await api.post("/api/leads/import", { leads });
      ui.toast(r.message || `Imported ${leads.length} leads`); q.reload();
    },
  });
  const bulkAssign = (ids, clear) => ui.form({
    title: `Assign ${ids.length} leads`, fields: [{ k: "owner", l: "New owner", t: "select", req: true, opts: options, s2: true }],
    onSave: async ({ owner }) => { await api.patch("/api/leads/bulk-assign", { leadIds: ids, ...personParts(owner) }); ui.toast("Leads assigned"); clear(); q.reload(); },
  });
  const bulkStatus = (ids, clear) => ui.form({
    title: `Update ${ids.length} leads`, fields: [{ k: "status", l: "Status", t: "select", req: true, opts: LEAD_STATUSES.filter((s) => s !== "Converted"), s2: true }],
    onSave: async (v) => { await api.patch("/api/leads/bulk-update", { leadIds: ids, ...v }); ui.toast("Status updated"); clear(); q.reload(); },
  });
  const convert = (l) => ui.confirm({ title: "Convert to deal?", text: `${l.name} will become a deal in the pipeline.`, yes: "Convert", onYes: async () => { await api.post(`/api/leads/${l._id}/convert`); ui.toast("Lead converted to deal"); q.reload(); } });
  const remove = (l) => ui.confirm({ title: "Delete lead?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/leads/${l._id}`); ui.toast("Lead deleted"); q.reload(); } });

  return (
    <Load q={q}>{(data) => {
      const rows = data.leads;
      return (
        <>
          <PageHead title="Leads" sub={`${data.total} lead${data.total === 1 ? "" : "s"} · ${data.counts?.Converted || 0} converted`}>
            <Seg value={view} onChange={setView} options={[["list", "List", "list"], ["board", "Board", "pipeline"]]} />
            <Btn icon="upload" onClick={importCsv}>Import</Btn>
            {isMgr ? <Btn icon="copy" onClick={() => nav("/duplicates")}>Duplicates</Btn> : null}
            <Btn kind="p" icon="plus" onClick={() => leadForm(ui, options, null, q.reload)}>Add lead</Btn>
          </PageHead>
          {view === "board" ? (
            <div className="card" style={{ padding: 10 }}>
              <Kanban stages={["Assigned", "Contacted", "Follow-up Scheduled", "Interested", "Qualified", "Converted"].map((s, i) => ({ k: s, l: s, c: SER[i] }))}
                items={rows} stageOf={(l) => l.status} sumOf={(its) => moneyK(sum(its, (x) => x.value))}
                onMove={(l, status) => status === "Converted" ? convert(l) : ui.run(() => api.put(`/api/leads/${l._id}`, { status }), `${l.name} → ${status}`, q.reload)}
                render={(l) => <Link to={`/leads/${l._id}`} style={{ color: "inherit", display: "block" }}><div className="tt">{l.name}</div><div className="muted" style={{ fontSize: 12 }}>{l.company}</div><div className="mt2"><span>{moneyK(l.value)}</span><span className="sp" /><span>{l.temperature}</span></div></Link>} />
            </div>
          ) : (
            <DataTable name="leads" rows={rows} ph="Search name, company, email, phone…" search={["name", "company", "email", "phone"]}
              onRow={(l) => nav(`/leads/${l._id}`)}
              filters={[{ k: "status", l: "Status", opts: LEAD_STATUSES }, { k: "source", l: "Source", opts: LEAD_SOURCES }, { k: "temperature", l: "Rating", opts: TEMPS }]}
              cols={[
                { k: "name", l: "Lead", r: (l) => <Who name={l.name} sub={[l.title, l.company].filter(Boolean).join(" · ")} /> },
                { k: "status", l: "Status", r: (l) => <Badge s={l.status} /> },
                { k: "source", l: "Source" },
                { k: "temperature", l: "Rating", r: (l) => <Badge s={l.temperature} /> },
                { k: "value", l: "Value", num: true, v: (l) => Number(l.value) || 0, r: (l) => money(l.value || 0) },
                { k: "owner", l: "Owner", v: (l) => l.owner?.name || "Unassigned" },
                { k: "lastActivityAt", l: "Last activity", r: (l) => <span className="muted">{rel(l.lastActivityAt)}</span> },
              ]}
              actions={(l) => [
                { label: "View details", icon: "eye", fn: () => nav(`/leads/${l._id}`) },
                { label: "Edit", icon: "edit", fn: () => leadForm(ui, options, l, q.reload) },
                l.status !== "Converted" && { label: "Convert to deal", icon: "swap", fn: () => convert(l) },
                { label: "Schedule follow-up", icon: "cal", fn: () => followUpForm(ui, "leads", l, q.reload) },
                { label: l.isSpam ? "Unmark spam" : "Mark as spam", icon: "flag", fn: () => ui.run(() => api.patch(`/api/leads/${l._id}/spam`, { isSpam: !l.isSpam }), "Updated", q.reload) },
                can("leads", "delete") && { label: "Delete", icon: "trash", danger: true, fn: () => remove(l) },
              ]}
              bulk={isMgr ? [
                { label: "Assign owner", icon: "user", fn: bulkAssign },
                { label: "Set status", icon: "flag", fn: bulkStatus },
                { label: "Delete", icon: "trash", danger: true, fn: (ids, clear) => ui.confirm({ title: `Delete ${ids.length} leads?`, danger: true, yes: "Delete", onYes: async () => { await api.del("/api/leads/bulk", { leadIds: ids }); ui.toast("Deleted"); clear(); q.reload(); } }) },
              ] : null} />
          )}
        </>
      );
    }}</Load>
  );
}

export function Comments({ base, record, onChange }) {
  const ui = useUI();
  const [text, setText] = useState("");
  const add = () => text.trim() && ui.run(() => api.post(`${base}/comments`, { text }), "Note added", () => { setText(""); onChange(); });
  return (
    <Card title="Notes">
      <div className="row" style={{ alignItems: "flex-start", marginBottom: 10 }}>
        <textarea className="in" placeholder="Add a note…" style={{ flex: 1, height: 60, padding: 8 }} value={text} onChange={(e) => setText(e.target.value)} />
        <Btn kind="p" onClick={add}>Add</Btn>
      </div>
      {record.comments?.length ? [...record.comments].reverse().map((c) => (
        <div className="note" key={c._id}>
          <div className="row"><b style={{ color: "var(--text)" }}>{c.authorName}</b>· {rel(c.createdAt)}<span className="sp" />
            <button type="button" className="lnk" style={{ color: "var(--text-3)" }} onClick={() => ui.run(() => api.del(`${base}/comments/${c._id}`), "Note deleted", onChange)}>Delete</button></div>
          {c.text}
        </div>
      )) : <p className="muted" style={{ margin: 0 }}>No notes yet.</p>}
    </Card>
  );
}

export const Timeline = ({ items }) => items?.length
  ? <div className="tl">{[...items].sort((a, b) => new Date(b.at) - new Date(a.at)).map((a, i) => <div className="te" key={i}><b>{a.text}</b><span>{a.actor} · {fdt(a.at)}</span></div>)}</div>
  : <Empty text="No activity yet" />;

export function LeadDetail() {
  const { id } = useParams();
  const ui = useUI();
  const nav = useNavigate();
  const { options } = usePeople();
  const [tab, setTab] = useState("overview");
  const q = useApi(() => api.get(`/api/leads/${id}`), [id]);
  return (
    <Load q={q}>{({ lead: l }) => (
      <>
        <PageHead title={l.name} sub={[l.title, l.company].filter(Boolean).join(" at ")} crumb={<><Link to="/leads">Leads</Link><Icon n="chevr" />{l.name}</>}>
          {!l.convertedToDeal
            ? <Btn kind="p" icon="swap" onClick={() => ui.confirm({ title: "Convert to deal?", yes: "Convert", onYes: async () => { await api.post(`/api/leads/${id}/convert`); ui.toast("Converted"); q.reload(); } })}>Convert to deal</Btn>
            : l.dealId || l.deal?._id ? <Btn kind="p" icon="deals" onClick={() => nav(`/deals/${l.deal?._id || l.dealId}`)}>Open deal</Btn> : null}
          <Btn icon="cal" onClick={() => followUpForm(ui, "leads", l, q.reload)}>Follow-up</Btn>
          <Menu items={[
            { label: "Edit lead", icon: "edit", fn: () => leadForm(ui, options, l, q.reload) },
            l.email && { label: "Send email", icon: "mail", fn: () => window.open(`mailto:${l.email}`) },
            (l.whatsapp || l.phone) && { label: "WhatsApp", icon: "wa", fn: () => window.open(`https://wa.me/${String(l.whatsapp || l.phone).replace(/\D/g, "")}`, "_blank", "noopener") },
            { label: "Delete lead", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete lead?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/leads/${id}`); nav("/leads"); } }) },
          ]} />
        </PageHead>
        <div className="card mb" style={{ padding: "12px 14px" }}>
          <div className="row w">
            <span className="t2">Status</span>
            <select className="in" style={{ width: 220 }} value={l.status} disabled={l.status === "Converted"} onChange={(e) => ui.run(() => api.put(`/api/leads/${id}`, { status: e.target.value }), "Status updated", q.reload)}>
              {LEAD_STATUSES.map((s) => <option key={s} disabled={s === "Converted"}>{s}</option>)}
            </select>
            <Badge s={l.status} /><span className="sp" /><span className="muted">Owner</span>
            <select className="in" style={{ width: 200 }} value={personValue(l)} onChange={(e) => ui.run(() => api.patch(`/api/leads/${id}/assign`, personParts(e.target.value)), "Owner updated", q.reload)}>
              {options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </div>
        </div>
        <Tabs value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["activity", "Activity", l.activity?.length || 0]]} />
        {tab === "overview" ? (
          <>
            <div className="grid g2">
              <Card title="Contact"><dl className="dl">
                <dt>Email</dt><dd>{l.email || "—"}</dd><dt>Phone</dt><dd>{l.phone || "—"}</dd><dt>WhatsApp</dt><dd>{l.whatsapp || "—"}</dd><dt>City</dt><dd>{l.address?.city || "—"}</dd><dt>Title</dt><dd>{l.title || "—"}</dd>
              </dl></Card>
              <Card title="Organisation & qualification"><dl className="dl">
                <dt>Company</dt><dd>{l.company || "—"}</dd><dt>Industry</dt><dd>{l.industry || "—"}</dd><dt>Source</dt><dd>{l.source || "—"}</dd><dt>Expected value</dt><dd>{money(l.value || 0)}</dd><dt>Rating</dt><dd>{l.temperature || "—"}</dd><dt>Follow-up</dt><dd>{l.followUpDate ? fdt(l.followUpDate) : "—"}</dd><dt>Created</dt><dd>{fdt(l.createdAt)}</dd><dt>Notes</dt><dd>{l.notes || "—"}</dd>
              </dl></Card>
            </div>
            <div className="mt"><Comments base={`/api/leads/${id}`} record={l} onChange={q.reload} /></div>
          </>
        ) : <Card title="Activity timeline"><Timeline items={l.activity} /></Card>}
      </>
    )}</Load>
  );
}

export function Duplicates() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/leads/duplicates"), []);
  return (
    <>
      <PageHead title="Duplicate Leads" sub="Leads that look like the same person. Merge them to keep one clean record." />
      <Load q={q}>{({ groups }) => groups.length ? groups.map((g, i) => {
        const leads = g.leads || g.items || [];
        return (
          <Card key={i} className="mb" np title={leads[0]?.name} sub={`${leads.length} records · matched on ${(g.matchedOn || []).join(", ")}`}
            acts={<Btn kind="sm p" icon="copy" onClick={() => ui.confirm({ title: "Merge leads?", text: `${leads.length - 1} record(s) will be merged into ${leads[0].name}.`, yes: "Merge", onYes: async () => { await api.post("/api/leads/merge", { primaryLeadId: leads[0]._id, duplicateLeadIds: leads.slice(1).map((l) => l._id) }); ui.toast("Leads merged"); q.reload(); } })}>Merge into first</Btn>}>
            <div className="tw"><table className="t"><thead><tr><th>Lead</th><th>Email</th><th>Phone</th><th>Status</th><th /></tr></thead>
              <tbody>{leads.map((l) => <tr key={l._id}><td><Who name={l.name} sub={l.company} /></td><td>{l.email}</td><td>{l.phone}</td><td><Badge s={l.status} /></td><td className="right"><Link to={`/leads/${l._id}`}>Open</Link></td></tr>)}</tbody></table></div>
          </Card>
        );
      }) : <Card><Empty text="No duplicate leads found" icon="checkc" /></Card>}</Load>
    </>
  );
}
