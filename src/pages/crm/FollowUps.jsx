import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { Avatar, Btn, Card, Empty, Load, PageHead, Seg, Tabs, useUI } from "../../components/ui.jsx";
import { fdt } from "../../lib.js";
import { followUpForm } from "./shared.jsx";

export default function FollowUps() {
  const ui = useUI();
  const [kind, setKind] = useState("leads");
  const [bucket, setBucket] = useState("today");
  const q = useApi(async () => {
    const [list, summary] = await Promise.all([api.get(`/api/${kind}/follow-ups`, { bucket, limit: 100 }), api.get(`/api/${kind}/follow-ups/summary`)]);
    return { list, summary };
  }, [kind, bucket]);
  const s = q.data?.summary || {};
  return (
    <>
      <PageHead title="Follow-ups" sub="Never let a conversation go cold">
        <Seg value={kind} onChange={setKind} options={[["leads", "Leads", "users"], ["deals", "Deals", "pipeline"]]} />
      </PageHead>
      <Tabs value={bucket} onChange={setBucket} tabs={[["overdue", "Overdue", s.overdue], ["today", "Today", s.today], ["upcoming", "Upcoming", s.upcoming]]} />
      <Load q={q}>{({ list }) => (
        <Card np>
          {list.items.length ? <div className="list">{list.items.map((r) => (
            <div className="li" key={r._id}>
              <Avatar name={r.name || r.dealName} sm />
              <div className="x"><Link to={`/${kind}/${r._id}`}><b>{r.name || r.dealName}</b></Link><span>{r.company} · {fdt(r.followUpDate)}</span></div>
              <Btn kind="sm" icon="cal" onClick={() => followUpForm(ui, kind, r, q.reload)}>Reschedule</Btn>
              <Btn kind="sm" icon="check" onClick={() => ui.run(() => api.patch(`/api/${kind}/${r._id}/follow-up`, { followUpDate: null }), "Follow-up completed", q.reload)}>Done</Btn>
            </div>
          ))}</div> : <Empty text="No follow-ups here" icon="checkc" />}
        </Card>
      )}</Load>
    </>
  );
}
