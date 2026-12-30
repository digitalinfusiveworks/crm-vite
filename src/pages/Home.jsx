import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { useApi } from "../hooks.js";
import { useAuth } from "../auth.jsx";
import { Avatar, Badge, Card, Empty, Icon, Kpi } from "../components/ui.jsx";
import { fds, moneyK, sum } from "../lib.js";

const soft = (p) => p.catch(() => null);

export default function Home() {
  const { user, isMgr } = useAuth();
  const member = user.accountType === "member";
  const q = useApi(async () => {
    const [deals, fu, pending, hol, bal, leads] = await Promise.all([
      soft(api.get("/api/deals")), soft(api.get("/api/leads/follow-ups/summary")),
      isMgr ? soft(api.get("/api/leaves/pending")) : null, soft(api.get("/api/holidays", { year: new Date().getFullYear() })),
      member ? soft(api.get("/api/leaves/balance")) : null, soft(api.get("/api/leads", { limit: 5 })),
    ]);
    return { deals, fu, pending, hol, bal, leads };
  }, []);
  const d = q.data || {};
  const open = (d.deals?.deals || []).filter((x) => !["won", "lost"].includes(x.stage));
  const hols = (d.hol?.holidays || []).filter((h) => new Date(h.date) >= new Date(new Date().toDateString())).slice(0, 3);
  const h = new Date().getHours();
  return (
    <>
      <div className="hero-band">
        <div style={{ position: "relative", zIndex: 1 }}>
          <div style={{ fontSize: 12.5, color: "#9ea3d9", marginBottom: 6 }}>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
          <h1>{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, {user.name?.split(" ")[0]}</h1>
          <p>Here's what's happening today.</p>
        </div>
      </div>
      <div className="kpis">
        <Kpi label="Open pipeline" value={moneyK(sum(open, (x) => x.value))} sub={`${open.length} deals`} icon="pipeline" to="/deals" />
        <Kpi label="Total leads" value={d.leads?.total ?? "—"} icon="users" to="/leads" />
        <Kpi label="Follow-ups due" value={d.fu ? d.fu.overdue + d.fu.today : "—"} sub="today & overdue" icon="cal" to="/follow-ups" />
        {isMgr
          ? <Kpi label="Leave approvals" value={d.pending?.total ?? "—"} sub="pending" icon="checkc" to="/leave" />
          : <Kpi label="Leave balance" value={d.bal ? sum(d.bal.balances, (b) => b.remaining) : "—"} sub="days available" icon="checkc" to="/leave" />}
      </div>
      <div className="grid g2">
        <Card title="Recent leads" np acts={<Link to="/leads">View all</Link>}>
          {d.leads?.leads?.length ? (
            <div className="list">{d.leads.leads.map((l) => <Link key={l._id} to={`/leads/${l._id}`} className="li cl" style={{ color: "inherit" }}><Avatar name={l.name} sm /><div className="x"><b>{l.name}</b><span>{l.company}</span></div><Badge s={l.status} /></Link>)}</div>
          ) : <Empty text={q.loading ? "Loading…" : "No leads yet"} />}
        </Card>
        <Card title="Upcoming holidays" np acts={<Link to="/holidays">View all</Link>}>
          {hols.length ? <div className="list">{hols.map((x) => <div className="li" key={x._id}><Icon n="sun" /><div className="x"><b>{x.name}</b><span>{fds(x.date)}</span></div><Badge s={x.type} /></div>)}</div> : <Empty text="No upcoming holidays" icon="sun" />}
        </Card>
      </div>
    </>
  );
}
