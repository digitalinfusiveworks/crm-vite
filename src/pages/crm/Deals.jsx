import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Icon, Load, Menu, PageHead, Seg, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { Kanban } from "../../components/charts.jsx";
import { fd, money, moneyK, sum } from "../../lib.js";
import { STAGES, dealForm, followUpForm, stageL } from "./shared.jsx";
import { Comments, Timeline } from "./Leads.jsx";

export function Deals() {
  const ui = useUI();
  const nav = useNavigate();
  const { can } = useAuth();
  const { options } = usePeople();
  const [view, setView] = useState("board");
  const q = useApi(() => api.get("/api/deals"), []);
  const move = (d, stage) => ui.run(() => api.patch(`/api/deals/${d._id}/move-stage`, { stage }), `${d.dealName} → ${stageL(stage)}`, q.reload);
  const actions = (d) => [
    { label: "View details", icon: "eye", fn: () => nav(`/deals/${d._id}`) },
    { label: "Edit", icon: "edit", fn: () => dealForm(ui, options, d, q.reload) },
    { label: "Schedule follow-up", icon: "cal", fn: () => followUpForm(ui, "deals", d, q.reload) },
    can("deals", "delete") && { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete deal?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/deals/${d._id}`); ui.toast("Deal deleted"); q.reload(); } }) },
  ];
  return (
    <Load q={q}>{(data) => {
      const deals = data.deals.filter((d) => !d.isSpam);
      return (
        <>
          <PageHead title="Deals & Pipeline" sub={`${deals.length} deal${deals.length === 1 ? "" : "s"} · ${moneyK(data.totalVal)} total · ${moneyK(data.weighted)} weighted`}>
            <Seg value={view} onChange={setView} options={[["board", "Board", "pipeline"], ["list", "List", "list"]]} />
            <Btn kind="p" icon="plus" onClick={() => dealForm(ui, options, null, q.reload)}>New deal</Btn>
          </PageHead>
          {view === "board" ? (
            <div className="card" style={{ padding: 10 }}>
              <Kanban stages={STAGES} items={deals} stageOf={(d) => d.stage} onMove={move} sumOf={(its) => moneyK(sum(its, (d) => d.value))}
                render={(d) => <Link to={`/deals/${d._id}`} style={{ color: "inherit", display: "block" }}><div className="tt">{d.dealName}</div><div className="muted" style={{ fontSize: 12 }}>{d.company}</div><div className="mt2"><span>{moneyK(d.value)}</span><span className="sp" /><span>{d.probability}%</span></div></Link>} />
            </div>
          ) : (
            <DataTable name="deals" rows={deals} actions={actions} onRow={(d) => nav(`/deals/${d._id}`)}
              filters={[{ k: "stage", l: "Stage", opts: STAGES.map((s) => [s.k, s.l]) }, { k: "segment", l: "Segment", opts: ["Enterprise", "Mid-market", "SMB"] }]}
              cols={[
                { k: "dealName", l: "Deal", r: (d) => <Who name={d.dealName} sub={d.company} /> },
                { k: "stage", l: "Stage", v: (d) => stageL(d.stage), r: (d) => <Badge s={d.stage} label={stageL(d.stage)} /> },
                { k: "value", l: "Value", num: true, r: (d) => money(d.value) },
                { k: "probability", l: "Probability", num: true, r: (d) => d.probability + "%" },
                { k: "owner", l: "Owner", v: (d) => d.owner?.name || "Unassigned" },
                { k: "expectedClose", l: "Expected close", r: (d) => fd(d.expectedClose) },
              ]} />
          )}
        </>
      );
    }}</Load>
  );
}

export function DealDetail() {
  const { id } = useParams();
  const ui = useUI();
  const nav = useNavigate();
  const { options } = usePeople();
  const [tab, setTab] = useState("overview");
  const q = useApi(() => api.get(`/api/deals/${id}`), [id]);
  const outcome = (o) => ui.confirm({ title: `Mark deal as ${o}?`, yes: "Confirm", onYes: async () => { await api.patch(`/api/deals/${id}/outcome/${o}`); ui.toast(`Marked ${o}`); q.reload(); } });
  return (
    <Load q={q}>{({ deal: d }) => (
      <>
        <PageHead title={d.dealName} sub={d.company} crumb={<><Link to="/deals">Deals</Link><Icon n="chevr" />{d.dealName}</>}>
          {!["won", "lost"].includes(d.stage) ? <><Btn kind="p" icon="check" onClick={() => outcome("won")}>Won</Btn><Btn icon="x" onClick={() => outcome("lost")}>Lost</Btn></> : null}
          <Btn icon="cal" onClick={() => followUpForm(ui, "deals", d, q.reload)}>Follow-up</Btn>
          <Menu items={[
            { label: "Edit deal", icon: "edit", fn: () => dealForm(ui, options, d, q.reload) },
            { label: "Delete deal", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete deal?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/deals/${id}`); nav("/deals"); } }) },
          ]} />
        </PageHead>
        <div className="card mb" style={{ padding: "12px 14px" }}>
          <div className="row w">{STAGES.map((s) => <Btn key={s.k} kind={`sm ${d.stage === s.k ? "p" : ""}`} onClick={() => d.stage !== s.k && ui.run(() => api.patch(`/api/deals/${id}/move-stage`, { stage: s.k }), "Stage updated", q.reload)}>{s.l}</Btn>)}</div>
        </div>
        <Tabs value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["activity", "Activity", d.activity?.length || 0]]} />
        {tab === "overview" ? (
          <>
            <div className="grid g2">
              <Card title="Deal"><dl className="dl"><dt>Value</dt><dd>{money(d.value)}</dd><dt>Probability</dt><dd>{d.probability}%</dd><dt>Segment</dt><dd>{d.segment || "—"}</dd><dt>Expected close</dt><dd>{fd(d.expectedClose)}</dd><dt>Owner</dt><dd>{d.owner?.name || "—"}</dd><dt>Follow-up</dt><dd>{fd(d.followUpDate)}</dd><dt>Days open</dt><dd>{d.daysOpen}</dd></dl></Card>
              <Card title="Contact"><dl className="dl"><dt>Name</dt><dd>{d.contactName || "—"}</dd><dt>Email</dt><dd>{d.contactEmail || "—"}</dd><dt>Phone</dt><dd>{d.contactPhone || "—"}</dd><dt>Company</dt><dd>{d.company}</dd><dt>Notes</dt><dd>{d.notes || "—"}</dd></dl>
                {d.fromLeadId ? <p><Link to={`/leads/${d.fromLeadId}`}>View original lead →</Link></p> : null}</Card>
            </div>
            <div className="mt"><Comments base={`/api/deals/${id}`} record={d} onChange={q.reload} /></div>
          </>
        ) : <Card title="Activity timeline"><Timeline items={d.activity} /></Card>}
      </>
    )}</Load>
  );
}
