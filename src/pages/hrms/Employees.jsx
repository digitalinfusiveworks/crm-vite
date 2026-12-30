import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Card, Empty, Icon, Load, PageHead, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fd, iso, money, personParts } from "../../lib.js";

const TYPES = ["Full-Time", "Part-Time", "Contract", "Intern"];
const lists = async () => {
  const [d, g, l] = await Promise.all([api.get("/api/employees/departments"), api.get("/api/employees/designations"), api.get("/api/employees/locations")]);
  return { departments: d.departments, designations: g.designations, locations: l.locations };
};
const opts = (a) => a.map((x) => [x._id, x.name]);

export function Employees() {
  const ui = useUI();
  const nav = useNavigate();
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState("people");
  const q = useApi(async () => {
    const [e, l, t] = await Promise.all([api.get("/api/employees", { limit: 500 }), lists(), api.get("/api/employees/teams").catch(() => ({ teams: [] }))]);
    return { employees: e.employees, total: e.total, teams: t.teams, ...l };
  }, []);

  const add = async () => {
    const { users } = await api.get("/api/employees/candidates");
    const free = users.filter((u) => !u.isEmployee);
    if (!free.length) return ui.toast("Everyone is already an employee. Invite a new user from Users first.", "info");
    ui.form({
      title: "Add employee", sub: "Promote a workspace user to an employee record",
      fields: [{ k: "memberId", l: "User", t: "select", req: true, s2: true, opts: free.map((u) => [u._id, `${u.name} (${u.email})`]) }, { k: "employeeCode", l: "Employee ID (optional)", s2: true }],
      onSave: async (v) => { await api.post("/api/employees", v); ui.toast("Employee added"); q.reload(); },
    });
  };
  const nameForm = (kind, singular, row) => ui.form({
    title: (row ? "Edit " : "New ") + singular, values: row || {},
    fields: [{ k: "name", l: "Name", req: true, s2: true }, ...(kind === "departments" || kind === "teams" ? [{ k: "description", l: "Description", t: "textarea" }] : [])],
    onSave: async (v) => { if (row) await api.put(`/api/employees/${kind}/${row._id}`, v); else await api.post(`/api/employees/${kind}`, v); ui.toast("Saved"); q.reload(); },
  });

  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Employees" sub={`${d.total} people`}>{isAdmin ? <Btn kind="p" icon="plus" onClick={() => ui.run(add)}>Add employee</Btn> : null}</PageHead>
        <Tabs value={tab} onChange={setTab} tabs={[["people", "Directory", d.employees.length], ["departments", "Departments", d.departments.length], ["designations", "Designations", d.designations.length], ["locations", "Locations", d.locations.length], ["teams", "Teams", d.teams.length]]} />
        {tab === "people" ? (
          <DataTable name="employees" rows={d.employees} onRow={(e) => nav(`/employees/${e._id}`)}
            filters={[{ k: "department", l: "Department", opts: d.departments.map((x) => x.name), v: (e) => e.department?.name }, { k: "employmentType", l: "Type", opts: TYPES }]}
            cols={[
              { k: "name", l: "Employee", r: (e) => <Who name={e.name} sub={e.email} /> }, { k: "employeeCode", l: "ID" },
              { k: "department", l: "Department", v: (e) => e.department?.name || "—" }, { k: "designation", l: "Designation", v: (e) => e.designation?.name || "—" },
              { k: "managerName", l: "Manager", v: (e) => e.managerName || "—" }, { k: "joiningDate", l: "Joined", r: (e) => fd(e.joiningDate) },
              { k: "status", l: "Status", r: (e) => <Badge s={e.status} /> },
            ]}
            actions={(e) => [{ label: "View profile", icon: "eye", fn: () => nav(`/employees/${e._id}`) }]} />
        ) : (
          <>
            {isAdmin ? <div className="row mb"><span className="sp" /><Btn icon="plus" onClick={() => nameForm(tab, tab.slice(0, -1))}>Add {tab.slice(0, -1)}</Btn></div> : null}
            <DataTable key={tab} name={tab} rows={d[tab]} cols={[{ k: "name", l: "Name" }, ...(tab === "teams" ? [{ k: "members", l: "Members", num: true, v: (t) => t.memberCount ?? t.members?.length ?? 0 }] : [])]}
              actions={isAdmin ? (r) => [
                { label: "Edit", icon: "edit", fn: () => nameForm(tab, tab.slice(0, -1), r) },
                tab === "teams" && { label: "Add members", icon: "uplus", fn: () => ui.form({ title: "Add to " + r.name, fields: [{ k: "memberIds", l: "Employees", t: "multi", req: true, s2: true, opts: opts(d.employees) }], onSave: async (v) => { await api.post(`/api/employees/teams/${r._id}/members`, v); ui.toast("Members added"); q.reload(); } }) },
                { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete?", text: r.name, danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/employees/${tab}/${r._id}`); q.reload(); } }) },
              ] : undefined} />
          </>
        )}
      </>
    )}</Load>
  );
}

export function EmployeeDetail() {
  const { id } = useParams();
  const ui = useUI();
  const nav = useNavigate();
  const { isAdmin, can } = useAuth();
  const { options } = usePeople();
  const q = useApi(async () => {
    const [detail, salary, shifts] = await Promise.all([api.get(`/api/employees/${id}`), api.get(`/api/employees/${id}/salary`).catch(() => null), api.get("/api/shifts").catch(() => ({ shifts: [] }))]);
    return { ...detail, salary, shifts: shifts.shifts };
  }, [id]);

  const editOrg = async (e) => {
    const l = await lists();
    ui.form({
      title: "Edit employment details", sub: e.name,
      fields: [
        { k: "employeeCode", l: "Employee ID" }, { k: "employmentType", l: "Employment type", t: "select", opts: TYPES },
        { k: "department", l: "Department", t: "select", opts: opts(l.departments) }, { k: "designation", l: "Designation", t: "select", opts: opts(l.designations) },
        { k: "location", l: "Location", t: "select", opts: opts(l.locations) }, { k: "joiningDate", l: "Joining date", t: "date" },
        { k: "manager", l: "Reporting manager", t: "select", opts: options.filter(([v]) => !v.endsWith(id)) },
        { k: "reason", l: "Reason for change", s2: true },
      ],
      values: {
        employeeCode: e.employeeCode, employmentType: e.employmentType, department: e.department?._id, designation: e.designation?._id, location: e.location?._id,
        joiningDate: e.joiningDate ? iso(e.joiningDate) : "", manager: e.reportingManager ? `${e.reportingManagerModel}:${e.reportingManager._id}` : "",
      },
      onSave: async ({ manager, ...v }) => {
        const body = { ...v, ...personParts(manager, "reportingManager", "reportingManagerModel") };
        Object.keys(body).forEach((k) => body[k] === "" && k !== "reason" && delete body[k]);
        await api.patch(`/api/employees/${id}`, body);
        ui.toast("Employee updated"); q.reload();
      },
    });
  };
  const setSalary = async () => {
    const { structures } = await api.get("/api/salary-structures");
    if (!structures.length) return ui.toast("Create a salary structure first (Payroll → Salary Structures)", "bad");
    ui.form({
      title: "Assign salary",
      fields: [
        { k: "salaryStructureId", l: "Salary structure", t: "select", req: true, opts: opts(structures.filter((s) => s.isActive)) }, { k: "annualCTC", l: "Annual CTC (₹)", t: "number", req: true, min: 1 },
        { k: "effectiveFrom", l: "Effective from", t: "date", req: true }, { k: "bankAccountName", l: "Account holder" }, { k: "bankAccountNumber", l: "Bank account number" }, { k: "bankIfsc", l: "IFSC" },
      ],
      onSave: async (v) => { Object.keys(v).forEach((k) => v[k] === "" && delete v[k]); await api.post(`/api/employees/${id}/salary`, v); ui.toast("Salary saved"); q.reload(); },
    });
  };

  return (
    <Load q={q}>{({ employee: e, directReports, documents, salary, shifts, onboarding }) => (
      <>
        <PageHead title={e.name} sub={[e.designation?.name, e.department?.name].filter(Boolean).join(" · ") || e.email} crumb={<><Link to="/employees">Employees</Link><Icon n="chevr" />{e.name}</>}>
          {onboarding && can("employees", "read") ? <Btn icon="onboard" onClick={() => nav(`/onboarding?employee=${id}`)}>Onboarding</Btn> : null}
          {isAdmin ? <Btn kind="p" icon="edit" onClick={() => ui.run(() => editOrg(e))}>Edit</Btn> : null}
          {isAdmin ? <Btn kind="d" icon="trash" onClick={() => ui.confirm({ title: "Remove employee record?", text: "The user account stays; only the employee record is removed.", input: "Reason", danger: true, yes: "Remove", onYes: async (reason) => { await api.del(`/api/employees/${id}`, { reason }); nav("/employees"); } })}>Remove</Btn> : null}
        </PageHead>
        <div className="grid g2">
          <Card title="Employment"><dl className="dl">
            <dt>Employee ID</dt><dd>{e.employeeCode || "—"}</dd><dt>Email</dt><dd>{e.email}</dd><dt>Type</dt><dd>{e.employmentType || "—"}</dd><dt>Joined</dt><dd>{fd(e.joiningDate)}</dd><dt>Location</dt><dd>{e.location?.name || "—"}</dd><dt>Manager</dt><dd>{e.managerName || "—"}</dd><dt>Status</dt><dd><Badge s={e.status} /></dd>
            <dt>Shift</dt><dd>{isAdmin ? <select className="in" value={e.shiftId || ""} onChange={(ev) => ui.run(() => api.patch(`/api/shifts/assign/${id}`, { shiftId: ev.target.value || null }), "Shift updated", q.reload)}><option value="">Default</option>{shifts.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select> : shifts.find((s) => s._id === e.shiftId)?.name || "Default"}</dd>
          </dl></Card>
          <Card title="Compensation" acts={isAdmin ? <Btn kind="sm" onClick={() => ui.run(setSalary)}>{salary?.current ? "Change" : "Assign"}</Btn> : null}>
            {salary?.current ? <><dl className="dl"><dt>Annual CTC</dt><dd>{money(salary.current.annualCTC)}</dd><dt>Effective</dt><dd>{fd(salary.current.effectiveFrom)}</dd></dl>
              <table className="t mt"><tbody>{salary.current.components?.map((c) => <tr key={c.code}><td>{c.name}</td><td className="muted">{c.category.replaceAll("_", " ")}</td><td className="right">{money(c.amount)}</td></tr>)}</tbody></table></> : <Empty text="No salary assigned" icon="rupee" />}
          </Card>
          <Card title="Direct reports" np>{directReports?.length ? <div className="list">{directReports.map((r) => <Link className="li cl" key={r._id} to={`/employees/${r._id}`}><Who name={r.name} sub={r.email} /></Link>)}</div> : <Empty text="No direct reports" />}</Card>
          <Card title="Documents" np>{documents?.length ? <div className="list">{documents.map((d) => <div className="li" key={d._id}><Icon n="file" /><div className="x"><b>{d.documentType}</b><span>{d.documentNumberMasked || d.documentNumber || ""}</span></div><Badge s={d.status || d.verificationStatus} /></div>)}</div> : <Empty text="No documents" icon="file" />}</Card>
        </div>
      </>
    )}</Load>
  );
}
