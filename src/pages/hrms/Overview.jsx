import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Avatar, Badge, Card, Empty, Kpi, Load, PageHead } from "../../components/ui.jsx";
import { HBars, Donut } from "../../components/charts.jsx";
import { fds, iso } from "../../lib.js";

const soft = (p) => p.catch(() => null);

export default function HrmsOverview() {
  const { isMgr } = useAuth();
  const q = useApi(async () => {
    const [emps, att, leaves, pending, rec, hol] = await Promise.all([
      soft(api.get("/api/employees", { limit: 500 })), isMgr ? soft(api.get("/api/attendance/team", { date: iso(new Date()) })) : soft(api.get("/api/attendance/my")),
      isMgr ? soft(api.get("/api/leaves/overview")) : null, isMgr ? soft(api.get("/api/leaves/pending")) : null,
      soft(api.get("/api/recruitment/dashboard")), soft(api.get("/api/holidays", { year: new Date().getFullYear() })),
    ]);
    return { emps, att, leaves, pending, rec, hol };
  }, [isMgr]);
  return (
    <>
      <PageHead title="HRMS Overview" sub="People, attendance and leave today" />
      <Load q={q}>{({ emps, att, pending, rec, hol }) => {
        const list = emps?.employees || [];
        const byDept = Object.entries(list.reduce((m, e) => { const k = e.department?.name || "Unassigned"; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([l, v]) => ({ l, v }));
        const s = att?.summary || {};
        const hols = (hol?.holidays || []).filter((h) => iso(h.date) >= iso(new Date())).slice(0, 4);
        return (
          <>
            <div className="kpis">
              <Kpi label="Headcount" value={emps ? emps.total : "—"} icon="users" to="/employees" />
              <Kpi label={isMgr ? "Present today" : "Days present this month"} value={s.present ?? "—"} sub={isMgr ? `${s.late || 0} late` : undefined} icon="clock" to="/attendance" />
              {isMgr ? <Kpi label="On leave today" value={s.onLeave ?? "—"} icon="cal" to="/leave" /> : null}
              {isMgr ? <Kpi label="Leave approvals" value={pending?.total ?? "—"} icon="checkc" to="/leave" /> : null}
              {rec ? <Kpi label="Open jobs" value={rec.openJobs} sub={`${rec.totalApplications} applications`} icon="briefcase" to="/recruitment" /> : null}
            </div>
            <div className="grid g3">
              <Card title="Headcount by department">{byDept.length ? <Donut items={byDept} /> : <Empty text="No employees yet" />}</Card>
              <Card title="Hiring pipeline">{rec ? <HBars items={Object.entries(rec.stages || {}).map(([l, v]) => ({ l: l.replaceAll("_", " "), v }))} /> : <Empty text="Not available" />}</Card>
              <Card title="Upcoming holidays" np>{hols.length ? <div className="list">{hols.map((h) => <div className="li" key={h._id}><div className="x"><b>{h.name}</b><span>{fds(h.date)}</span></div><Badge s={h.type} /></div>)}</div> : <Empty text="No upcoming holidays" />}</Card>
            </div>
            <Card className="mt" title="Newest employees" np acts={<Link to="/employees">View all</Link>}>
              <div className="list">{[...list].sort((a, b) => String(b.joiningDate || "").localeCompare(String(a.joiningDate || ""))).slice(0, 5).map((e) => <Link key={e._id} to={`/employees/${e._id}`} className="li cl" style={{ color: "inherit" }}><Avatar name={e.name} sm /><div className="x"><b>{e.name}</b><span>{e.designation?.name || e.role?.name || e.email}</span></div><Badge s={e.status} /></Link>)}</div>
            </Card>
          </>
        );
      }}</Load>
    </>
  );
}
