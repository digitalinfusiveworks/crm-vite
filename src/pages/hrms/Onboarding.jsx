import { Link, useSearchParams } from "react-router-dom";
import { api, uploadFile } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Load, PageHead, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { cap, fd, fdt, iso } from "../../lib.js";

const SECTIONS = {
  personalDetails: ["Personal details", [["dateOfBirth", "Date of birth", "date"], ["gender", "Gender"], ["maritalStatus", "Marital status"], ["nationality", "Nationality"]]],
  contactDetails: ["Contact details", [["personalEmail", "Personal email", "email"], ["alternatePhone", "Alternate phone", "tel"]]],
  address: ["Address", [["line1", "Address line 1"], ["line2", "Address line 2"], ["city", "City"], ["state", "State"], ["postalCode", "PIN code"], ["country", "Country"]]],
  emergencyContact: ["Emergency contact", [["name", "Name"], ["relationship", "Relationship"], ["phone", "Phone", "tel"]]],
};
const label = (s) => cap(String(s || "").replaceAll("_", " ").toLowerCase());
const show = (v, t) => (t === "date" ? fd(v) : v || "—");

export function MyOnboarding() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/onboarding/me"), []);
  if (q.error?.data?.code === "NOT_AN_EMPLOYEE") return <><PageHead title="My Onboarding" /><Card><Empty text={q.error.message} icon="onboard" /></Card></>;

  const edit = (key, data) => {
    const [title, fields] = SECTIONS[key];
    ui.form({
      title,
      fields: fields.map(([k, l, t]) => ({ k, l, t: t || "text" })),
      values: { ...data, dateOfBirth: data?.dateOfBirth ? iso(data.dateOfBirth) : "" },
      onSave: async (v) => { Object.keys(v).forEach((k) => v[k] === "" && delete v[k]); await api.patch("/api/onboarding/me", { [key]: v }); ui.toast("Saved"); q.reload(); },
    });
  };
  const addDoc = () => ui.form({
    title: "Add identity document",
    fields: [
      { k: "documentType", l: "Type", t: "select", req: true, opts: ["PAN", "AADHAAR", "DRIVING_LICENCE", "PASSPORT"] }, { k: "documentNumber", l: "Document number", req: true },
      { k: "file", l: "Scan (PDF or image)", t: "file", req: true, accept: ".pdf,image/*", s2: true },
    ],
    onSave: async ({ file, ...v }) => {
      const fileId = await uploadFile("identity_document", q.data.onboarding.employeeId || q.data.onboarding._id, file);
      await api.post("/api/onboarding/me/documents", { ...v, fileId });
      ui.toast("Document added"); q.reload();
    },
  });

  return (
    <Load q={q}>{({ onboarding: o, documents, pendingPolicies, policiesCompleted }) => {
      const editable = !["SUBMITTED_FOR_VERIFICATION", "UNDER_REVIEW", "RESUBMITTED", "APPROVED"].includes(o.status) && (policiesCompleted || !pendingPolicies?.length);
      const corrections = (o.fieldVerifications || []).filter((f) => f.note && f.status !== "VERIFIED");
      return (
        <>
          <PageHead title="My Onboarding" sub="Complete your details for verification"><Badge s={o.status} label={label(o.status)} />
            {editable ? <Btn kind="p" icon="check" onClick={() => ui.confirm({ title: "Submit for verification?", text: "I declare the information provided is true and correct.", yes: "Submit", onYes: async () => { await api.post("/api/onboarding/me/submit", { declaration: true }); ui.toast("Submitted"); q.reload(); } })}>Submit</Btn> : null}
          </PageHead>
          {corrections.length ? <div className="banner"><span><b>Corrections needed:</b> {corrections.map((c) => `${label(c.field)}: ${c.note}`).join("; ")}</span></div> : null}
          {!policiesCompleted && pendingPolicies?.length ? <div className="banner info"><span>Acknowledge these policies first: {pendingPolicies.map((p) => p.title).join(", ")}. <Link to="/policies">Open policies</Link></span></div> : null}
          <div className="grid g2">
            {Object.entries(SECTIONS).map(([key, [title, fields]]) => (
              <Card key={key} title={title} acts={editable ? <Btn kind="sm" icon="edit" onClick={() => edit(key, o[key])}>Edit</Btn> : null}>
                <dl className="dl">{fields.map(([k, l, t]) => <div key={k} style={{ display: "contents" }}><dt>{l}</dt><dd>{show(o[key]?.[k], t)}</dd></div>)}</dl>
              </Card>
            ))}
          </div>
          <Card className="mt" title="Documents" np acts={editable ? <Btn kind="sm" icon="plus" onClick={addDoc}>Add document</Btn> : null}>
            {documents.length ? <div className="list">{documents.map((d) => <div className="li" key={d._id}><div className="x"><b>{label(d.documentType)}</b><span>{d.documentNumberMasked || d.documentNumber}</span></div><Badge s={d.status || d.verificationStatus} /></div>)}</div> : <Empty text="No documents uploaded" icon="file" />}
          </Card>
        </>
      );
    }}</Load>
  );
}

function Review({ id, onDone }) {
  const ui = useUI();
  const q = useApi(() => api.get(`/api/onboarding/${id}/review`), [id]);
  const post = (path, body, msg) => ui.run(() => api.post(`/api/onboarding/${id}/${path}`, body), msg, () => { q.reload(); onDone(); });
  const ask = (path, title, extra = {}) => ui.confirm({ title, input: "Reason", required: true, yes: title, onYes: async (reason) => { await api.post(`/api/onboarding/${id}/${path}`, { ...extra, reason }); ui.toast("Done"); q.reload(); onDone(); } });
  return (
    <Load q={q}>{({ employee, onboarding: o, documents }) => {
      const status = (field) => o.fieldVerifications?.find((f) => f.field === field)?.status;
      const actions = (targetType, field) => <div className="row"><Btn kind="sm" icon="check" onClick={() => post("verify", { targetType, field, status: "VERIFIED" }, "Verified")}>Verify</Btn><Btn kind="sm" onClick={() => ask("request-correction", "Request correction", { targetType, field })}>Correction</Btn></div>;
      return (
        <>
          <PageHead title={employee.name} sub={employee.email} crumb={<Link to="/onboarding">Review queue</Link>}>
            <Badge s={o.status} label={label(o.status)} />
            <Btn onClick={() => post("verify-all", {}, "All verified")}>Verify all</Btn>
            <Btn kind="p" icon="checkc" onClick={() => post("approve", {}, "Onboarding approved")}>Approve</Btn>
            <Btn kind="d" onClick={() => ask("reject", "Reject")}>Reject</Btn>
          </PageHead>
          <div className="grid g2">{Object.entries(SECTIONS).map(([key, [title, fields]]) => (
            <Card key={key} title={title} acts={<div className="row">{status(key) ? <Badge s={status(key)} label={label(status(key))} /> : null}{actions("section", key)}</div>}>
              <dl className="dl">{fields.map(([k, l, t]) => <div key={k} style={{ display: "contents" }}><dt>{l}</dt><dd>{show(o[key]?.[k], t)}</dd></div>)}</dl>
            </Card>
          ))}</div>
          <Card className="mt" title="Documents" np>{documents.length ? <div className="list">{documents.map((d) => <div className="li" key={d._id}><div className="x"><b>{label(d.documentType)}</b><span>{d.documentNumberMasked || d.documentNumber}</span></div>{d.fileId ? <Btn kind="sm" icon="eye" onClick={() => ui.run(async () => { const r = await api.get(`/api/files/${d.fileId?._id || d.fileId}/download-url`); window.open(r.url || r.downloadUrl, "_blank", "noopener"); })}>View</Btn> : null}{actions("document", d.documentType)}</div>)}</div> : <Empty text="No documents" icon="file" />}</Card>
        </>
      );
    }}</Load>
  );
}

export default function OnboardingQueue() {
  const [params, setParams] = useSearchParams();
  const { isMgr } = useAuth();
  const q = useApi(() => api.get("/api/onboarding/review-queue"), []);
  const id = params.get("employee");
  if (id) return <Review id={id} onDone={q.reload} />;
  return (
    <>
      <PageHead title="Onboarding" sub="Verify new joiners">{isMgr ? <Link className="btn" to="/onboarding/me">My onboarding</Link> : null}</PageHead>
      <Load q={q}>{({ queue }) => (
        <DataTable name="onboarding" rows={queue} emptyText="Nothing to review" onRow={(r) => setParams({ employee: r.employeeId._id })}
          cols={[
            { k: "name", l: "Employee", v: (r) => r.employeeId.name, r: (r) => <Who name={r.employeeId.name} sub={r.employeeId.email} /> },
            { k: "manager", l: "Manager", v: (r) => r.employeeId.managerName || "—" },
            { k: "status", l: "Status", r: (r) => <Badge s={r.status} label={label(r.status)} /> },
            { k: "submittedAt", l: "Submitted", r: (r) => fdt(r.submittedAt) },
          ]}
          actions={(r) => [{ label: "Review", icon: "eye", fn: () => setParams({ employee: r.employeeId._id }) }]} />
      )}</Load>
    </>
  );
}
