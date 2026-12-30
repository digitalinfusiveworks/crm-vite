import { api } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { Btn, Card, Kpi, Load, PageHead, useUI } from "../../components/ui.jsx";
import { HBars, Donut } from "../../components/charts.jsx";
import { moneyK, pct, sum } from "../../lib.js";
import { STAGES, leadForm, dealForm } from "./shared.jsx";

export default function CrmOverview() {
  const ui = useUI();
  const { options } = usePeople();
  const q = useApi(async () => {
    const [leads, deals, fu] = await Promise.all([api.get("/api/leads", { limit: 500 }), api.get("/api/deals"), api.get("/api/leads/follow-ups/summary")]);
    return { leads, deals, fu };
  }, []);
  return (
    <>
      <PageHead title="CRM Overview" sub="Your sales performance at a glance">
        <Btn kind="p" icon="plus" onClick={() => leadForm(ui, options, null, q.reload)}>Add lead</Btn>
        <Btn icon="deals" onClick={() => dealForm(ui, options, null, q.reload)}>New deal</Btn>
      </PageHead>
      <Load q={q}>{({ leads, deals, fu }) => {
        const L = leads.leads, D = deals.deals.filter((d) => !d.isSpam);
        const open = D.filter((d) => !["won", "lost"].includes(d.stage)), won = D.filter((d) => d.stage === "won"), lost = D.filter((d) => d.stage === "lost");
        const conv = leads.counts?.Converted || 0;
        const sources = Object.entries(L.reduce((m, l) => (l.source ? { ...m, [l.source]: (m[l.source] || 0) + 1 } : m), {})).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, v]) => ({ l, v }));
        const reps = Object.entries(won.reduce((m, d) => ({ ...m, [d.owner?.name || "Unassigned"]: (m[d.owner?.name || "Unassigned"] || 0) + (d.value || 0) }), {})).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }));
        return (
          <>
            <div className="kpis">
              <Kpi label="Total leads" value={leads.total} sub={`${conv} converted · ${pct(conv, leads.total)}%`} icon="users" to="/leads" />
              <Kpi label="Open pipeline" value={moneyK(sum(open, (d) => d.value))} sub={`${open.length} deals`} icon="pipeline" to="/deals" />
              <Kpi label="Weighted forecast" value={moneyK(sum(open, (d) => (d.value * d.probability) / 100))} sub="probability-adjusted" icon="trend" />
              <Kpi label="Won (all time)" value={moneyK(sum(won, (d) => d.value))} sub={`Win rate ${pct(won.length, won.length + lost.length)}%`} icon="award" />
              <Kpi label="Follow-ups due" value={fu.overdue + fu.today} sub="today & overdue" icon="cal" to="/follow-ups" />
            </div>
            <div className="grid g3">
              <Card title="Pipeline funnel"><HBars fmt={moneyK} items={STAGES.slice(0, 5).map((s) => ({ l: `${s.l} (${D.filter((d) => d.stage === s.k).length})`, v: sum(D.filter((d) => d.stage === s.k), (d) => d.value), c: s.c }))} /></Card>
              <Card title="Lead sources"><Donut items={sources} /></Card>
              <Card title="Revenue won by rep"><HBars items={reps} fmt={moneyK} /></Card>
            </div>
          </>
        );
      }}</Load>
    </>
  );
}
