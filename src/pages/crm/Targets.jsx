import { api, download } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { Badge, Btn, Card, Empty, Load, PageHead, Menu, useUI } from "../../components/ui.jsx";
import { fds, iso, money } from "../../lib.js";

export default function Targets() {
  const ui = useUI();
  const q = useApi(async () => {
    const [options, list] = await Promise.all([api.get("/api/sales-targets/options"), api.get("/api/sales-targets/targets", { limit: 100 })]);
    return { options, list };
  }, []);

  const form = (options, t) => {
    const owners = [
      ...options.people.map((p) => [`Individual:${p.ownerModel}:${p._id}`, p.name]),
      ...options.teams.map((x) => [`Team:EmployeeTeam:${x._id}`, `Team · ${x.name}`]),
    ];
    ui.form({
      title: t ? "Edit target" : "New sales target",
      fields: [
        { k: "name", l: "Target name", req: true, s2: true }, { k: "owner", l: "Assigned to", t: "select", req: true, opts: owners },
        { k: "metric", l: "Metric", t: "select", req: true, opts: options.metrics.map((m) => [m.key, m.label]) },
        { k: "period", l: "Period", t: "select", req: true, opts: ["Daily", "Weekly", "Monthly", "Quarterly", "Yearly", "Custom"], def: "Monthly" },
        { k: "targetValue", l: "Target value", t: "number", req: true, min: 0.01 },
        { k: "startDate", l: "Start date", t: "date", req: true }, { k: "endDate", l: "End date", t: "date", req: true },
        { k: "status", l: "Status", t: "select", req: true, opts: ["Active", "Paused", "Completed"], def: "Active" },
        { k: "description", l: "Description", t: "textarea" },
      ],
      values: t ? { ...t, owner: `${t.ownerType}:${t.ownerModel}:${t.ownerId}`, startDate: iso(t.startDate), endDate: iso(t.endDate) } : {},
      onSave: async ({ owner, ...v }) => {
        const [ownerType, ownerModel, ownerId] = owner.split(":");
        const body = { ...v, ownerType, ownerModel, ownerId, currency: t?.currency || options.currency };
        if (t) await api.put(`/api/sales-targets/targets/${t._id}`, { ...body, version: t.version });
        else await api.post("/api/sales-targets/targets", body);
        ui.toast("Target saved"); q.reload();
      },
    });
  };

  return (
    <Load q={q}>{({ options, list }) => (
      <>
        <PageHead title="Sales Targets" sub="Targets, achievement and forecast">
          <Btn icon="download" onClick={() => ui.run(() => download("/api/sales-targets/reports", "sales-targets.csv", { format: "csv" }))}>Export CSV</Btn>
          {options.canManage ? <Btn kind="p" icon="plus" onClick={() => form(options)}>New target</Btn> : null}
        </PageHead>
        {list.targets.length ? <div className="grid g2">{list.targets.map((t) => {
          const m = t.metrics || {};
          const unit = options.metrics.find((x) => x.key === t.metric);
          const fmt = (v) => (v == null ? "—" : unit?.unit === "currency" ? money(v, t.currency) : unit?.unit === "percent" ? v + "%" : v);
          return (
            <Card key={t._id} title={t.name} sub={t.ownerName} acts={<div className="row"><Badge s={m.state} tone={/risk|behind|missed/i.test(m.state) ? "bad" : /achiev|track/i.test(m.state) ? "ok" : "info"} />
              {options.canManage ? <Menu items={[
                { label: "Edit", icon: "edit", fn: () => form(options, t) },
                { label: "Duplicate", icon: "copy", fn: () => ui.run(() => api.post(`/api/sales-targets/targets/${t._id}/duplicate`), "Duplicated", q.reload) },
                { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete target?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/sales-targets/targets/${t._id}`, { version: t.version }); q.reload(); } }) },
              ]} /> : null}</div>}>
              <div className="row" style={{ marginBottom: 6 }}><b>{unit?.label}</b><span className="sp" /><span className="muted">{fds(t.startDate)} – {fds(t.endDate)}</span></div>
              <div className="bar"><i style={{ width: `${Math.min(100, m.achievement || 0)}%` }} /></div>
              <dl className="dl mt"><dt>Target</dt><dd>{fmt(t.targetValue)}</dd><dt>Actual</dt><dd>{fmt(m.actual)} ({Math.round(m.achievement || 0)}%)</dd><dt>Remaining</dt><dd>{fmt(m.remaining)}</dd><dt>Forecast</dt><dd>{fmt(m.forecast)}</dd></dl>
            </Card>
          );
        })}</div> : <Card><Empty text="No sales targets yet" icon="target" /></Card>}
      </>
    )}</Load>
  );
}
