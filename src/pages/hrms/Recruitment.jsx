import { useState } from "react";
import { api } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { Badge, Btn, Card, Empty, Kpi, Load, PageHead, Seg, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { Kanban, SER } from "../../components/charts.jsx";
import { cap, fd, fdt } from "../../lib.js";

const BASE = "/api/recruitment";
const L = (s) => cap(String(s || "").replaceAll("_", " ").toLowerCase());
const JOB_NEXT = { DRAFT: ["OPEN"], OPEN: ["ON_HOLD", "CLOSED"], ON_HOLD: ["OPEN", "CLOSED"], CLOSED: ["OPEN"] };
const FINAL = ["SELECTED", "OFFER", "OFFER_ACCEPTED", "HIRED"];

export default function Recruitment() {
  const ui = useUI();
  const [tab, setTab] = useState("pipeline");
  const [view, setView] = useState("board");
  const q = useApi(async () => {
    const [meta, dash, jobs, candidates, apps, interviews] = await Promise.all([
      api.get(`${BASE}/meta`), api.get(`${BASE}/dashboard`), api.get(`${BASE}/records/jobs`, { limit: 100 }), api.get(`${BASE}/records/candidates`, { limit: 100 }),
      api.get(`${BASE}/records/applications`, { limit: 100 }), api.get(`${BASE}/interviews`).catch(() => ({ items: [] })),
    ]);
    return { meta, dash, jobs: jobs.items, candidates: candidates.items, apps: apps.items, interviews: interviews.items || [] };
  }, []);
  const reload = q.reload;
  const people = (meta) => meta.people.map((p) => [p._id, p.name]);

  const jobForm = (job) => ui.form({
    title: job ? "Edit job" : "New job", size: "lg", values: job || {},
    fields: [
      { k: "title", l: "Job title", req: true }, { k: "department", l: "Department" }, { k: "location", l: "Location" }, { k: "headcount", l: "Openings", t: "number", def: 1, min: 1 },
      { k: "workMode", l: "Work mode", t: "select", opts: ["On-site", "Hybrid", "Remote"] }, { k: "employmentType", l: "Employment type", t: "select", opts: ["Full-Time", "Part-Time", "Contract", "Intern"] },
      { k: "salaryMin", l: "Salary from (₹/yr)", t: "number", min: 0 }, { k: "salaryMax", l: "Salary to (₹/yr)", t: "number", min: 0 },
      { k: "description", l: "Description", t: "textarea", hint: "Needed before the job can be opened" },
    ],
    onSave: async (v) => {
      Object.keys(v).forEach((k) => v[k] === "" && delete v[k]);
      if (job) await api.patch(`${BASE}/records/jobs/${job._id}`, { ...v, revision: job.__v });
      else await api.post(`${BASE}/records/jobs`, v);
      ui.toast("Job saved"); reload();
    },
  });
  const candidateForm = (meta) => ui.form({
    title: "Add candidate",
    fields: [{ k: "name", l: "Name", req: true }, { k: "email", l: "Email", t: "email", req: true }, { k: "phone", l: "Phone", t: "tel" }, { k: "source", l: "Source", t: "select", opts: meta.sources }, { k: "experienceYears", l: "Experience (years)", t: "number", min: 0 }, { k: "skills", l: "Skills (comma separated)", t: "textarea" }],
    onSave: async (v) => {
      v.skills = v.skills ? v.skills.split(",").map((s) => s.trim()).filter(Boolean) : [];
      Object.keys(v).forEach((k) => v[k] === "" && delete v[k]);
      await api.post(`${BASE}/records/candidates`, v); ui.toast("Candidate added"); reload();
    },
  });
  const apply = (d, candidateId) => ui.form({
    title: "Add application", values: { candidateId },
    fields: [{ k: "candidateId", l: "Candidate", t: "select", req: true, s2: true, opts: d.candidates.map((c) => [c._id, `${c.name} (${c.email})`]) }, { k: "jobId", l: "Job", t: "select", req: true, s2: true, opts: d.jobs.filter((j) => j.status === "OPEN").map((j) => [j._id, j.title]), hint: "Only open jobs are listed" }],
    onSave: async (v) => { await api.post(`${BASE}/records/applications`, v); ui.toast("Application added"); reload(); },
  });

  const act = (a, action, extra = {}, label = L(action)) => ui.confirm({
    title: `${label} — ${a.candidateName}`, input: "Note", required: true, yes: label,
    onYes: async (note) => { await api.post(`${BASE}/applications/${a._id}/action`, { action, note, revision: a.__v, ...extra }); ui.toast("Updated"); reload(); },
  });
  const move = (a, stage) => {
    if (FINAL.includes(stage)) return ui.toast("Use Record decision / Create offer for the final stages", "info");
    act(a, "move", { stage }, `Move to ${L(stage)}`);
  };
  const screen = (a) => ui.form({
    title: "Screening", sub: a.candidateName,
    fields: [{ k: "score", l: "Score (0–5)", t: "number", req: true, min: 0, max: 5 }, { k: "recommendation", l: "Recommendation", t: "select", req: true, opts: ["SHORTLIST", "HOLD", "REJECT"] }, { k: "note", l: "Notes", t: "textarea", req: true }],
    onSave: async (v) => { await api.post(`${BASE}/applications/${a._id}/action`, { action: "screen", revision: a.__v, ...v }); ui.toast("Screening saved"); reload(); },
  });
  const decide = (a) => ui.form({
    title: "Selection decision", sub: a.candidateName,
    fields: [{ k: "decision", l: "Decision", t: "select", req: true, opts: ["SELECT", "HOLD", "REJECT"], s2: true }, { k: "note", l: "Reason", t: "textarea", req: true }],
    onSave: async (v) => { await api.post(`${BASE}/applications/${a._id}/action`, { action: "evaluate", revision: a.__v, ...v }); ui.toast("Decision recorded"); reload(); },
  });
  const interview = (a, meta) => ui.form({
    title: "Schedule interview", sub: a.candidateName,
    fields: [
      { k: "stage", l: "Round", t: "select", req: true, opts: (a.stages || meta.stages).filter((s) => /INTERVIEW|ROUND/.test(s)).map((s) => [s, L(s)]) }, { k: "type", l: "Type", t: "select", opts: ["Video", "Phone", "In person"], def: "Video" },
      { k: "start", l: "Start", t: "datetime", req: true }, { k: "duration", l: "Duration (minutes)", t: "select", req: true, opts: ["30", "45", "60", "90"], def: "60" },
      { k: "participants", l: "Interviewers", t: "multi", req: true, opts: people(meta), s2: true }, { k: "meetingLink", l: "Meeting link (https)", s2: true }, { k: "location", l: "Location", s2: true },
    ],
    onSave: async (v) => { await api.post(`${BASE}/applications/${a._id}/interviews`, { ...v, duration: Number(v.duration), revision: a.__v }); ui.toast("Interview scheduled"); reload(); },
  });
  const offer = (a, meta) => ui.form({
    title: "Create offer", sub: a.candidateName,
    fields: [{ k: "compensation", l: "Annual compensation", t: "number", req: true, min: 1 }, { k: "currency", l: "Currency", def: "INR" }, { k: "expiresAt", l: "Offer expires", t: "date", req: true }, { k: "joiningDate", l: "Joining date", t: "date", req: true }, { k: "approverId", l: "Approver", t: "select", opts: people(meta) }, { k: "terms", l: "Terms", t: "textarea", req: true }, { k: "benefits", l: "Benefits", t: "textarea" }],
    onSave: async (v) => { await api.post(`${BASE}/applications/${a._id}/offers`, { ...v, revision: a.__v }); ui.toast("Offer drafted"); reload(); },
  });
  const offerAct = (a, o, action) => ui.confirm({
    title: `${L(action.replace("-", " "))} offer?`, input: "Note", required: true, yes: "Confirm",
    onYes: async (note) => { await api.post(`${BASE}/applications/${a._id}/offers/${o._id}/action`, { action, note, revision: a.__v }); ui.toast("Offer updated"); reload(); },
  });
  const feedback = (i) => ui.form({
    title: "Interview feedback", sub: i.candidateName,
    fields: [
      { k: "recommendation", l: "Recommendation", t: "select", req: true, s2: true, opts: ["STRONG_YES", "YES", "MAYBE", "NO", "STRONG_NO"].map((x) => [x, L(x)]) },
      ...["overall", "technical", "communication", "competency", "behavior"].map((k) => ({ k, l: cap(k) + " (1–5)", t: "number", req: true, min: 1, max: 5 })),
      { k: "strengths", l: "Strengths", t: "textarea" }, { k: "concerns", l: "Concerns", t: "textarea" },
    ],
    onSave: async (v) => { await api.post(`${BASE}/applications/${i.applicationId}/interviews/${i._id}`, { action: "feedback", revision: i.applicationRevision, ...v }); ui.toast("Feedback submitted"); reload(); },
  });

  const appActions = (d) => (a) => {
    const live = a.status === "ACTIVE";
    const openOffer = a.offers?.find((o) => !["REJECTED", "WITHDRAWN", "EXPIRED"].includes(o.status));
    return [
      live && !openOffer && { label: "Screen", icon: "check", fn: () => screen(a) },
      live && !FINAL.includes(a.stage) && { label: "Schedule interview", icon: "cal", fn: () => interview(a, d.meta) },
      live && !openOffer && { label: "Record decision", icon: "flag", fn: () => decide(a) },
      live && ["SELECTED", "OFFER"].includes(a.stage) && !openOffer && { label: "Create offer", icon: "file", fn: () => offer(a, d.meta) },
      openOffer?.status === "DRAFT" && { label: "Submit offer for approval", icon: "send", fn: () => offerAct(a, openOffer, "submit") },
      openOffer?.status === "PENDING_APPROVAL" && { label: "Approve offer", icon: "checkc", fn: () => offerAct(a, openOffer, "approve") },
      openOffer?.status === "APPROVED" && { label: "Send offer", icon: "mail", fn: () => offerAct(a, openOffer, "send") },
      ["SENT", "VIEWED"].includes(openOffer?.status) && { label: "Record acceptance", icon: "award", fn: () => offerAct(a, openOffer, "record-acceptance") },
      openOffer && !["ACCEPTED"].includes(openOffer.status) && { label: "Withdraw offer", icon: "x", fn: () => offerAct(a, openOffer, "withdraw") },
      live && { label: "Put on hold", icon: "pause", fn: () => act(a, "hold") },
      a.status === "ON_HOLD" && { label: "Resume", icon: "play", fn: () => act(a, "resume") },
      (live || a.status === "ON_HOLD") && { label: "Reject", icon: "x", danger: true, fn: () => act(a, "reject") },
      ["REJECTED", "WITHDRAWN"].includes(a.status) && { label: "Reopen", icon: "refresh", fn: () => act(a, "reopen") },
    ];
  };

  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Recruitment" sub="Jobs, candidates and hiring pipeline">
          {tab === "pipeline" ? <><Seg value={view} onChange={setView} options={[["board", "Board", "pipeline"], ["list", "List", "list"]]} /><Btn kind="p" icon="plus" onClick={() => apply(d)}>Add application</Btn></> : null}
          {tab === "jobs" ? <Btn kind="p" icon="plus" onClick={() => jobForm()}>New job</Btn> : null}
          {tab === "candidates" ? <Btn kind="p" icon="uplus" onClick={() => candidateForm(d.meta)}>Add candidate</Btn> : null}
        </PageHead>
        <div className="kpis">
          <Kpi label="Open jobs" value={d.dash.openJobs} icon="briefcase" /><Kpi label="Applications" value={d.dash.totalApplications} icon="users" />
          <Kpi label="Interviews scheduled" value={d.dash.scheduledInterviews} icon="cal" /><Kpi label="Offers pending" value={d.dash.pendingOffers} icon="file" /><Kpi label="Hired" value={d.dash.hired} icon="award" />
        </div>
        <Tabs value={tab} onChange={setTab} tabs={[["pipeline", "Pipeline", d.apps.length], ["jobs", "Jobs", d.jobs.length], ["candidates", "Candidates", d.candidates.length], ["interviews", "Interviews", d.interviews.length]]} />
        {tab === "pipeline" && view === "board" ? (d.apps.length ? <div className="card" style={{ padding: 10 }}>
          <Kanban stages={d.meta.stages.map((s, i) => ({ k: s, l: L(s), c: SER[i % SER.length] }))} items={d.apps} stageOf={(a) => a.stage} onMove={move}
            render={(a) => <><div className="tt">{a.candidateName}</div><div className="muted" style={{ fontSize: 12 }}>{a.jobTitle}</div><div className="mt2"><Badge s={a.status} label={L(a.status)} /></div></>} />
        </div> : <Card><Empty text="No applications yet" icon="briefcase" /></Card>) : null}
        {tab === "pipeline" && view === "list" ? <DataTable name="applications" rows={d.apps} actions={appActions(d)}
          filters={[{ k: "stage", l: "Stage", opts: d.meta.stages.map((s) => [s, L(s)]) }, { k: "status", l: "Status", opts: ["ACTIVE", "ON_HOLD", "REJECTED", "WITHDRAWN", "HIRED"].map((s) => [s, L(s)]) }]}
          cols={[{ k: "candidateName", l: "Candidate", r: (a) => <Who name={a.candidateName} sub={a.candidateEmail} /> }, { k: "jobTitle", l: "Job" }, { k: "stage", l: "Stage", r: (a) => <Badge s={a.stage} label={L(a.stage)} /> }, { k: "status", l: "Status", r: (a) => <Badge s={a.status} label={L(a.status)} /> }, { k: "appliedAt", l: "Applied", r: (a) => fd(a.appliedAt) }]} /> : null}
        {tab === "pipeline" && view === "board" && d.apps.length ? <p className="muted">Drag a card to move stage. Switch to List for screening, interviews and offers.</p> : null}
        {tab === "jobs" ? <DataTable name="jobs" rows={d.jobs}
          cols={[{ k: "title", l: "Job" }, { k: "department", l: "Department" }, { k: "location", l: "Location" }, { k: "headcount", l: "Openings", num: true }, { k: "status", l: "Status", r: (j) => <Badge s={j.status} label={L(j.status)} /> }]}
          actions={(j) => [{ label: "Edit", icon: "edit", fn: () => jobForm(j) }, ...(JOB_NEXT[j.status] || []).map((s) => ({ label: `Mark ${L(s)}`, icon: "flag", fn: () => ui.run(() => api.post(`${BASE}/jobs/${j._id}/status`, { status: s, revision: j.__v }), "Job updated", reload) }))]} /> : null}
        {tab === "candidates" ? <DataTable name="candidates" rows={d.candidates}
          cols={[{ k: "name", l: "Candidate", r: (c) => <Who name={c.name} sub={c.email} /> }, { k: "phone", l: "Phone" }, { k: "source", l: "Source" }, { k: "experienceYears", l: "Experience", num: true }]}
          actions={(c) => [{ label: "Apply to a job", icon: "plus", fn: () => apply(d, c._id) }]} /> : null}
        {tab === "interviews" ? <DataTable name="interviews" rows={d.interviews} emptyText="No interviews scheduled"
          cols={[{ k: "candidateName", l: "Candidate" }, { k: "jobTitle", l: "Job" }, { k: "stage", l: "Round", v: (i) => L(i.stage) }, { k: "start", l: "When", r: (i) => fdt(i.start) }, { k: "status", l: "Status", r: (i) => <Badge s={i.status} label={L(i.status)} /> }]}
          actions={(i) => [
            { label: "Submit feedback", icon: "note", fn: () => feedback(i) },
            ...["COMPLETED", "CANCELLED"].filter((s) => s !== i.status).map((s) => ({ label: `Mark ${L(s)}`, icon: "flag", fn: () => ui.run(() => api.post(`${BASE}/applications/${i.applicationId}/interviews/${i._id}`, { status: s, revision: i.applicationRevision }), "Updated", reload) })),
          ]} /> : null}
      </>
    )}</Load>
  );
}
