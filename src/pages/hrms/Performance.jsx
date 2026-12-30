import { useState } from "react";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { Badge, Btn, Card, Empty, Icon, Load, PageHead, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { cap, fd, iso, personParts } from "../../lib.js";

const BASE = "/api/performance";
const L = (s) => cap(String(s || "").replaceAll("_", " ").toLowerCase());
const PHASES = ["GOAL_SETTING", "IN_PROGRESS", "SELF_ASSESSMENT", "MANAGER_REVIEW", "CALIBRATION", "FINALIZATION"];
const DEADLINES = [["start", "Cycle start"], ["goalDeadline", "Goals due"], ["selfDeadline", "Self review due"], ["peerDeadline", "Peer review due"], ["managerDeadline", "Manager review due"], ["ackDeadline", "Acknowledge by"], ["end", "Cycle end"]];

function Participant({ id, onBack }) {
  const ui = useUI();
  const q = useApi(() => api.get(`${BASE}/participants/${id}`), [id]);
  return (
    <Load q={q}>{(p) => {
      const c = p.cycle;
      const act = (action, body, msg = "Saved") => ui.run(() => api.post(`${BASE}/participants/${id}/actions/${action}`, { revision: p.__v, ...body }), msg, q.reload);
      const goalForm = (g) => ui.form({
        title: g ? "Edit goal" : "New goal",
        fields: [
          { k: "title", l: "Goal", req: true, s2: true }, { k: "description", l: "Expected result and evidence", t: "textarea", req: true },
          { k: "metric", l: "Measured as", t: "select", req: true, opts: [["HIGHER", "Higher is better"], ["LOWER", "Lower is better"], ["BINARY", "Done / not done"], ["MANUAL", "Manager rating"]], def: "HIGHER" },
          { k: "unit", l: "Unit" }, { k: "baseline", l: "Starting value", t: "number", def: 0 }, { k: "target", l: "Target", t: "number", def: 100 },
          { k: "weight", l: "Weight %", t: "number", req: true, min: 0.01, max: 100 }, { k: "due", l: "Due date", t: "date", req: true },
          ...(g ? [{ k: "reason", l: "Reason for change", req: true, s2: true }] : []),
        ],
        values: g ? { ...g, due: iso(g.due) } : {},
        onSave: async (v) => { await api.post(`${BASE}/participants/${id}/actions/goal`, { ...v, goalId: g?._id, revision: p.__v }); ui.toast("Goal saved"); q.reload(); },
      });
      const progress = (g) => ui.form({
        title: "Record progress", sub: g.title,
        fields: [{ k: "current", l: `Current total (${g.unit || "value"})`, t: "number", req: true }, { k: "note", l: "Evidence / note", t: "textarea", req: true }],
        onSave: async (v) => { await api.post(`${BASE}/participants/${id}/actions/progress`, { ...v, mode: "TOTAL", goalId: g._id, revision: p.__v }); ui.toast("Progress recorded"); q.reload(); },
      });
      const verify = (g) => g.metric === "MANUAL"
        ? ui.form({ title: "Verify goal", sub: g.title, fields: [{ k: "manualRating", l: "Quality rating (1–5)", t: "number", req: true, min: 1, max: 5, s2: true }], onSave: async (v) => { await api.post(`${BASE}/participants/${id}/actions/verify-goal`, { ...v, goalId: g._id, revision: p.__v }); ui.toast("Verified"); q.reload(); } })
        : act("verify-goal", { goalId: g._id }, "Verified");
      const assess = (kind) => {
        const cur = p[kind] || {};
        const goals = p.goals.filter((g) => g.status !== "CANCELLED");
        ui.form({
          title: kind === "self" ? "Self assessment" : "Manager assessment", size: "lg",
          fields: [
            ...c.config.questions.map((x) => ({ k: "q_" + x.key, l: x.label + (x.required ? " *" : ""), t: "textarea" })),
            ...goals.map((g) => ({ k: "g_" + g._id, l: `Rating 1–5: ${g.title}`, t: "number", min: 1, max: 5 })),
            ...(kind === "manager" ? goals.map((g) => ({ k: "r_" + g._id, l: `Reason if rating differs from suggestion: ${g.title}`, s2: true })) : []),
            ...c.config.competencies.map((x) => ({ k: "c_" + x, l: `${x} (1–5)`, t: "number", min: 1, max: 5 })),
            { k: "summary", l: "Overall summary", t: "textarea" }, { k: "submit", l: "Submit (locks the assessment)", t: "check", s2: true },
          ],
          values: {
            summary: cur.summary,
            ...Object.fromEntries(Object.entries(cur.answers || {}).map(([k, v]) => ["q_" + k, v])),
            ...Object.fromEntries(Object.entries(cur.goalRatings || {}).map(([k, v]) => ["g_" + k, v])),
            ...Object.fromEntries(Object.entries(cur.competencyRatings || {}).map(([k, v]) => ["c_" + k, v])),
          },
          onSave: async (v) => {
            const pick = (prefix) => Object.fromEntries(Object.entries(v).filter(([k, x]) => k.startsWith(prefix) && x !== "" && x != null).map(([k, x]) => [k.slice(prefix.length), x]));
            await api.post(`${BASE}/participants/${id}/actions/${v.submit ? "assessment-submit" : "assessment-save"}`, { kind, revision: p.__v, summary: v.summary, answers: pick("q_"), goalRatings: pick("g_"), goalRatingReasons: pick("r_"), competencyRatings: pick("c_") });
            ui.toast(v.submit ? "Submitted" : "Draft saved"); q.reload();
          },
        });
      };
      const release = p.appraisal?.publications?.at?.(-1);
      return (
        <>
          <PageHead title={p.employeeName} sub={`${c.name} · ${L(c.status)}`} crumb={<><button type="button" className="lnk" onClick={onBack}>Performance</button><Icon n="chevr" />{p.employeeName}</>}>
            <Btn onClick={() => assess("self")}>Self assessment</Btn>
            <Btn onClick={() => assess("manager")}>Manager assessment</Btn>
            <Btn onClick={() => act("calculate", {}, "Calculated")}>Calculate</Btn>
            <Btn onClick={() => ui.confirm({ title: "Approve appraisal?", yes: "Approve", onYes: async () => { await api.post(`${BASE}/participants/${id}/actions/approve`, { revision: p.__v }); ui.toast("Approved"); q.reload(); } })}>Approve</Btn>
            <Btn kind="p" onClick={() => ui.confirm({ title: "Publish to employee?", yes: "Publish", onYes: async () => { await api.post(`${BASE}/participants/${id}/actions/publish`, { revision: p.__v }); ui.toast("Published"); q.reload(); } })}>Publish</Btn>
          </PageHead>
          <Card title="Goals" np acts={<Btn kind="sm" icon="plus" onClick={() => goalForm()}>Add goal</Btn>}>
            {p.goals.length ? <div className="list">{p.goals.map((g) => (
              <div className="li" key={g._id}>
                <div className="x"><b>{g.title} · {g.weight}%</b><span>{g.current ?? g.baseline ?? 0} / {g.target} {g.unit} · due {fd(g.due)}</span></div>
                <Badge s={g.verified ? "Verified" : L(g.agreement || g.status)} />
                <Btn kind="sm" onClick={() => progress(g)}>Progress</Btn><Btn kind="sm" onClick={() => verify(g)}>Verify</Btn><Btn kind="sm" icon="edit" onClick={() => goalForm(g)} />
              </div>
            ))}</div> : <Empty text="No goals yet" icon="target" />}
            {p.goals.length ? <div className="row" style={{ padding: 12 }}><span className="sp" /><Btn kind="sm" onClick={() => act("submit-goals", {}, "Goals submitted")}>Submit goals</Btn><Btn kind="sm p" onClick={() => act("approve-goals", {}, "Goals approved")}>Approve goals</Btn></div> : null}
          </Card>
          <div className="grid g2 mt">
            {["self", "manager"].map((k) => <Card key={k} title={k === "self" ? "Self review" : "Manager review"} acts={<Badge s={L(p[k]?.status || "Open")} />}>{p[k]?.summary ? <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{p[k].summary}</p> : <Empty text="Not written yet" />}</Card>)}
          </div>
          <Card className="mt" title="Appraisal" acts={<Badge s={L(p.appraisal?.status || "Pending")} />}>
            <dl className="dl"><dt>Final score</dt><dd>{p.appraisal?.calibration?.score ?? p.appraisal?.calculation?.score ?? release?.score ?? "—"}</dd><dt>Acknowledged</dt><dd>{release?.acknowledgedAt ? fd(release.acknowledgedAt) : "—"}</dd></dl>
            {release && !release.acknowledgedAt ? <Btn kind="sm p" onClick={() => ui.confirm({ title: "Acknowledge appraisal", input: "Comment", yes: "Acknowledge", onYes: async (comment) => { await api.post(`${BASE}/participants/${id}/released/acknowledge`, { revision: p.__v, comment }); ui.toast("Acknowledged"); q.reload(); } })}>Acknowledge</Btn> : null}
          </Card>
        </>
      );
    }}</Load>
  );
}

export default function Performance() {
  const ui = useUI();
  const [tab, setTab] = useState("reviews");
  const [open, setOpen] = useState(null);
  const q = useApi(async () => {
    const [meta, cycles, participants] = await Promise.all([api.get(`${BASE}/meta`), api.get(`${BASE}/cycles`), api.get(`${BASE}/participants`, { limit: 100 })]);
    return { meta, cycles: cycles.items, participants };
  }, []);
  if (open) return <Participant id={open} onBack={() => { setOpen(null); q.reload(); }} />;

  const newCycle = (meta) => {
    const who = meta.reviewers.map((r) => [`${r.type}:${r._id}`, r.name]);
    ui.form({
      title: "New review cycle", size: "lg",
      fields: [
        { k: "name", l: "Name", req: true }, { k: "type", l: "Type", t: "select", req: true, opts: [["ANNUAL", "Annual"], ["HALF_YEARLY", "Half yearly"], ["QUARTERLY", "Quarterly"], ["PROBATION", "Probation"]], def: "QUARTERLY" },
        ...DEADLINES.map(([k, l]) => ({ k, l, t: "date", req: true })),
        { k: "manager", l: "Manager", t: "select", req: true, opts: who }, { k: "hr", l: "HR", t: "select", req: true, opts: who }, { k: "approver", l: "Final approver", t: "select", req: true, opts: who },
        { k: "employeeIds", l: "Employees", t: "multi", req: true, s2: true, opts: meta.employees.map((e) => [e._id, e.name]) },
        { k: "policyConfirmed", l: "I confirm the scoring, privacy and eligibility policy for this cycle", t: "check", s2: true },
      ],
      onSave: async ({ manager, hr, approver, employeeIds, policyConfirmed, ...v }) => {
        if (!policyConfirmed) throw new Error("Confirm the policy to continue");
        const config = { assignmentVersion: 2, policyConfirmed, requiredCalibration: false, ...personParts(manager, "managerId", "managerType"), ...personParts(hr, "hrId", "hrType"), ...personParts(approver, "approverId", "approverType") };
        await api.post(`${BASE}/cycles`, { ...v, config, employeeIds, dateOnly: true, timezone: "Asia/Kolkata" });
        ui.toast("Cycle created as draft"); q.reload();
      },
    });
  };
  const cycleAct = (c, action, body = {}, msg = "Updated") => ui.run(() => api.post(`${BASE}/cycles/${c._id}/${action}`, { revision: c.__v, ...body }), msg, q.reload);
  const launch = (c, meta) => ui.form({
    title: "Launch cycle", sub: c.name,
    fields: [{ k: "employeeIds", l: "Employees", t: "multi", req: true, s2: true, opts: meta.employees.map((e) => [e._id, e.name]) }],
    values: { employeeIds: (c.eligibility?.employeeIds || []).map(String) },
    onSave: async (v) => { await api.post(`${BASE}/cycles/${c._id}/publish`, { ...v, revision: c.__v }); ui.toast("Cycle launched"); q.reload(); },
  });

  return (
    <Load q={q}>{({ meta, cycles, participants }) => (
      <>
        <PageHead title="Performance" sub="Goals, reviews and appraisals">{meta.isAdmin ? <Btn kind="p" icon="plus" onClick={() => newCycle(meta)}>New cycle</Btn> : null}</PageHead>
        <Tabs value={tab} onChange={setTab} tabs={[["reviews", "Reviews", participants.total], ["cycles", "Cycles", cycles.length]]} />
        {tab === "reviews" ? <DataTable name="reviews" rows={participants.items} onRow={(r) => setOpen(r._id)} emptyText="No reviews yet"
          cols={[{ k: "employeeName", l: "Employee", r: (r) => <Who name={r.employeeName} /> }, { k: "cycleName", l: "Cycle", v: (r) => r.cycleName || cycles.find((c) => c._id === r.cycleId)?.name || "—" }, { k: "selfStatus", l: "Self", r: (r) => <Badge s={L(r.selfStatus || "Open")} /> }, { k: "managerStatus", l: "Manager", r: (r) => <Badge s={L(r.managerStatus || "Open")} /> }, { k: "appraisalStatus", l: "Appraisal", r: (r) => <Badge s={L(r.appraisalStatus || "Pending")} /> }]}
          actions={(r) => [{ label: "Open", icon: "eye", fn: () => setOpen(r._id) }]} /> : null}
        {tab === "cycles" ? <DataTable name="cycles" rows={cycles} emptyText="No cycles yet"
          cols={[{ k: "name", l: "Cycle" }, { k: "type", l: "Type", v: (c) => L(c.type) }, { k: "start", l: "Start", r: (c) => fd(c.start) }, { k: "end", l: "End", r: (c) => fd(c.end) }, { k: "status", l: "Status", r: (c) => <Badge s={c.status} label={L(c.status)} /> }]}
          actions={meta.isAdmin ? (c) => {
            const next = PHASES[PHASES.indexOf(c.status) + 1];
            return [
              c.status === "DRAFT" && { label: "Launch", icon: "play", fn: () => launch(c, meta) },
              PHASES.includes(c.status) && next && { label: `Advance to ${L(next)}`, icon: "arrow", fn: () => cycleAct(c, "phase", { status: next }) },
              !["DRAFT", "COMPLETED", "CANCELLED"].includes(c.status) && { label: "Complete cycle", icon: "checkc", fn: () => cycleAct(c, "complete") },
              !["COMPLETED", "CANCELLED"].includes(c.status) && { label: "Cancel cycle", icon: "x", danger: true, fn: () => ui.confirm({ title: "Cancel cycle?", input: "Reason", required: true, danger: true, yes: "Cancel cycle", onYes: async (reason) => { await api.post(`${BASE}/cycles/${c._id}/cancel`, { reason, revision: c.__v }); q.reload(); } }) },
            ];
          } : undefined} /> : null}
      </>
    )}</Load>
  );
}
