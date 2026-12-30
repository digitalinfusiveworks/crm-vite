import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, download } from "../../api/client.js";
import { useApi } from "../../hooks.js";
import { Badge, Btn, Card, Empty, Icon, Kpi, Load, Menu, PageHead, Tabs, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { HBars } from "../../components/charts.jsx";
import { cap, fd, fdt, iso, money, moneyK, monthL, sum } from "../../lib.js";

const L = (s) => cap(String(s || "").replaceAll("_", " ").replaceAll("-", " ").toLowerCase());
const fy = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; };
const nextFy = () => { const y = Number(fy().slice(0, 4)); return [`${y - 1}-${y}`, `${y}-${y + 1}`, `${y + 1}-${y + 2}`]; };
const emp = (r) => r.employeeId?.name || r.employeeName || "—";
const employees = () => api.get("/api/employees", { limit: 500 }).then((r) => r.employees.map((e) => [e._id, e.name]));

export function PayrollHome() {
  const nav = useNavigate();
  const q = useApi(async () => {
    const [runs, salaries, config, analytics] = await Promise.all([api.get("/api/payroll/runs"), api.get("/api/employee-salaries"), api.get("/api/payroll/configuration"), api.get("/api/reports/payroll/analytics").catch(() => ({ trend: [] }))]);
    return { runs: runs.runs, salaries: salaries.salaries, config: config.configuration, trend: analytics.trend };
  }, []);
  return (
    <>
      <PageHead title="Payroll" sub="Run payroll, payslips and compliance"><Btn kind="p" icon="play" onClick={() => nav("/payroll/runs")}>Payroll runs</Btn></PageHead>
      <Load q={q}>{({ runs, salaries, config, trend }) => {
        const last = runs[0];
        return (
          <>
            {!config?.isComplete ? <div className="banner"><Icon n="alert" /><span>Payroll setup is incomplete. <Link to="/payroll/settings">Finish settings</Link> before running payroll.</span></div> : null}
            <div className="kpis">
              <Kpi label="Employees on payroll" value={salaries.length} icon="users" to="/payroll/salaries" />
              <Kpi label="Monthly CTC" value={moneyK(sum(salaries, (s) => s.monthlyCTC))} icon="rupee" />
              <Kpi label="Latest run" value={last ? monthL(last.period) : "—"} sub={last ? L(last.status) : "No runs yet"} icon="play" to="/payroll/runs" />
              <Kpi label="Latest net pay" value={last?.totals ? moneyK(last.totals.netPayroll) : "—"} icon="trend" />
            </div>
            <Card title="Net payroll trend">{trend.length ? <HBars fmt={moneyK} items={trend.map((t) => ({ l: t.period, v: t.netPayroll ?? t.net ?? 0 }))} /> : <Empty text="Appears after payroll is locked or published" icon="trend" />}</Card>
          </>
        );
      }}</Load>
    </>
  );
}

export function Runs() {
  const ui = useUI();
  const [open, setOpen] = useState(null);
  const q = useApi(async () => {
    const [r, g] = await Promise.all([api.get("/api/payroll/runs"), api.get("/api/payroll/groups")]);
    return { runs: r.runs, groups: g.groups };
  }, []);
  const create = (groups) => ui.form({
    title: "New payroll run",
    fields: [{ k: "period", l: "Month", t: "month", req: true }, { k: "payrollGroupId", l: "Payroll group", t: "select", opts: groups.map((g) => [g._id, g.name]) }, { k: "notes", l: "Notes", t: "textarea" }],
    onSave: async (v) => { if (!v.payrollGroupId) delete v.payrollGroupId; const r = await api.post("/api/payroll/runs", v); ui.toast("Run created"); q.reload(); setOpen(r.run._id); },
  });
  if (open) return <Run id={open} onBack={() => { setOpen(null); q.reload(); }} />;
  return (
    <Load q={q}>{({ runs, groups }) => (
      <>
        <PageHead title="Payroll Runs" sub="Draft → Calculate → Review → Approve → Lock → Publish"><Btn kind="p" icon="plus" onClick={() => create(groups)}>New run</Btn></PageHead>
        <DataTable name="runs" rows={runs} onRow={(r) => setOpen(r._id)} emptyText="No payroll runs yet"
          cols={[{ k: "period", l: "Month", r: (r) => <b>{monthL(r.period)}</b> }, { k: "runType", l: "Type", v: (r) => L(r.runType) }, { k: "emps", l: "Employees", num: true, v: (r) => r.totals?.employeeCount || 0 }, { k: "net", l: "Net pay", num: true, v: (r) => r.totals?.netPayroll || 0, r: (r) => money(r.totals?.netPayroll || 0) }, { k: "status", l: "Status", r: (r) => <Badge s={r.status} label={L(r.status)} /> }, { k: "paymentStatus", l: "Payment", r: (r) => (r.paymentStatus ? <Badge s={L(r.paymentStatus)} /> : "—") }]}
          actions={(r) => [{ label: "Open", icon: "eye", fn: () => setOpen(r._id) }, r.status === "DRAFT" && { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete run?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/payroll/runs/${r._id}`); q.reload(); } }) }]} />
      </>
    )}</Load>
  );
}

function Run({ id, onBack }) {
  const ui = useUI();
  const q = useApi(async () => {
    const [r, e] = await Promise.all([api.get(`/api/payroll/runs/${id}`), api.get(`/api/payroll/runs/${id}/employees`, { limit: 500 })]);
    return { run: r.run, rows: e.employees };
  }, [id]);
  const step = (action, msg, body) => ui.run(async () => {
    const r = await api.post(`/api/payroll/runs/${id}/${action}`, body);
    if (action === "validate" && r && r.valid === false) throw new Error(`${r.blockingExceptionCount} blocking exception(s). See the Issues column.`);
  }, msg, q.reload);
  const ask = (action, title, field, extra = {}) => ui.confirm({ title, input: cap(field), required: field !== "note", yes: title, onYes: async (v) => { await api.post(`/api/payroll/runs/${id}/${action}`, { ...extra, [field]: v }); ui.toast("Done"); q.reload(); } });
  return (
    <Load q={q}>{({ run, rows }) => {
      const s = run.status;
      const t = run.totals || {};
      return (
        <>
          <PageHead title={`Payroll · ${monthL(run.period)}`} sub={`${L(run.runType)} run`} crumb={<><button type="button" className="lnk" onClick={onBack}>Payroll runs</button><Icon n="chevr" />{monthL(run.period)}</>}>
            <Badge s={s} label={L(s)} />
            {["DRAFT", "CALCULATED", "REJECTED", "VALIDATION_FAILED", "REOPENED"].includes(s) ? <Btn kind="p" icon="refresh" onClick={() => step("calculate", "Calculated")}>Calculate</Btn> : null}
            {s === "CALCULATED" ? <><Btn icon="check" onClick={() => step("validate", "Validation passed")}>Validate</Btn><Btn icon="send" onClick={() => step("submit-review", "Sent for review")}>Submit for review</Btn></> : null}
            {s === "UNDER_REVIEW" ? <><Btn kind="p" icon="checkc" onClick={() => step("approve", "Approved")}>Approve</Btn><Btn icon="x" onClick={() => ask("reject", "Reject", "comments")}>Reject</Btn></> : null}
            {s === "APPROVED" ? <><Btn kind="p" icon="lock" onClick={() => step("lock", "Locked")}>Lock</Btn><Btn onClick={() => ask("reopen", "Reopen", "reason")}>Reopen</Btn></> : null}
            {s === "LOCKED" ? <><Btn kind="p" icon="send" onClick={() => step("publish", "Published")}>Publish</Btn><Btn onClick={() => ask("unlock", "Unlock", "reason")}>Unlock</Btn></> : null}
            {["LOCKED", "PUBLISHED"].includes(s) ? <>
              <Btn icon="file" onClick={() => ui.run(() => api.post("/api/payslips/bulk-generate", { payrollRunId: id }), "Payslips generated")}>Generate payslips</Btn>
              <Btn icon="rupee" onClick={() => ask("mark-paid", "Mark as paid", "reference")}>Mark paid</Btn></> : null}
          </PageHead>
          <div className="kpis">
            <Kpi label="Employees" value={t.employeeCount || 0} icon="users" /><Kpi label="Gross" value={money(t.grossPayroll || 0)} icon="rupee" /><Kpi label="Deductions" value={money(t.totalDeductions || 0)} icon="percent" />
            <Kpi label="Net pay" value={money(t.netPayroll || 0)} icon="trend" /><Kpi label="Exceptions" value={t.exceptionCount || 0} icon="alert" />
          </div>
          <DataTable name="run-employees" rows={rows} emptyText="Calculate the run to see employees"
            cols={[{ k: "employeeName", l: "Employee", r: (r) => <Who name={r.employeeName} sub={r.employeeCode} /> }, { k: "days", l: "Paid / working", v: (r) => `${(r.inputs?.workingDays ?? 0) - (r.inputs?.lopDays ?? 0)} / ${r.inputs?.workingDays ?? 0}` }, { k: "grossEarnings", l: "Gross", num: true, r: (r) => money(r.grossEarnings) }, { k: "totalDeductions", l: "Deductions", num: true, r: (r) => money(r.totalDeductions) }, { k: "netPay", l: "Net", num: true, r: (r) => <b>{money(r.netPay)}</b> }, { k: "issues", l: "Issues", v: (r) => (r.exceptions || []).map((e) => e.message).join("; ") || "—" }]} />
        </>
      );
    }}</Load>
  );
}

export function Salaries() {
  const q = useApi(() => api.get("/api/employee-salaries"), []);
  const nav = useNavigate();
  return (
    <>
      <PageHead title="Employee Salaries" sub="Assign or change a salary from the employee's profile" />
      <Load q={q}>{({ salaries }) => <DataTable name="salaries" rows={salaries} onRow={(s) => nav(`/employees/${s.employeeId?._id}`)} emptyText="No salaries assigned yet"
        cols={[{ k: "name", l: "Employee", v: emp, r: (s) => <Who name={emp(s)} sub={s.employeeId?.employeeCode} /> }, { k: "annualCTC", l: "Annual CTC", num: true, r: (s) => money(s.annualCTC) }, { k: "monthlyCTC", l: "Monthly CTC", num: true, r: (s) => money(s.monthlyCTC) }, { k: "effectiveFrom", l: "Effective from", r: (s) => fd(s.effectiveFrom) }]} />}</Load>
    </>
  );
}

export function Structures() {
  const ui = useUI();
  const q = useApi(async () => {
    const [s, c] = await Promise.all([api.get("/api/salary-structures"), api.get("/api/salary-components")]);
    return { structures: s.structures, components: c.components };
  }, []);
  const create = (components, s) => ui.form({
    title: s ? `New version — ${s.name}` : "New salary structure", size: "lg",
    fields: [...(s ? [] : [{ k: "name", l: "Name", req: true }, { k: "description", l: "Description", t: "textarea" }]), { k: "effectiveFrom", l: "Effective from", t: "date", req: true, def: iso(new Date()) }, { k: "componentIds", l: "Components", t: "multi", req: true, s2: true, opts: components.filter((c) => c.isActive).map((c) => [c._id, `${c.name} (${L(c.category)})`]) }],
    onSave: async (v) => { if (s) await api.post(`/api/salary-structures/${s._id}/versions`, v); else await api.post("/api/salary-structures", v); ui.toast("Saved"); q.reload(); },
  });
  return (
    <Load q={q}>{({ structures, components }) => (
      <>
        <PageHead title="Salary Structures" sub="Bundles of components used to split CTC"><Btn kind="p" icon="plus" onClick={() => create(components)}>New structure</Btn></PageHead>
        {structures.length ? <div className="grid g3">{structures.map((s) => (
          <Card key={s._id} title={s.name} acts={<div className="row"><Badge s={s.isActive ? "Active" : "Inactive"} /><Menu items={[
            { label: "New version", icon: "copy", fn: () => create(components, s) },
            { label: s.isActive ? "Deactivate" : "Activate", icon: "power", fn: () => ui.run(() => api.patch(`/api/salary-structures/${s._id}`, { isActive: !s.isActive }), "Updated", q.reload) },
            { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete structure?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/salary-structures/${s._id}`); q.reload(); } }) },
          ]} /></div>}>
            <div className="muted">Version {s.activeVersion?.version ?? "—"}</div>
            <ul>{s.activeVersion?.components?.map((c) => <li key={c.code}>{c.name}</li>)}</ul>
          </Card>
        ))}</div> : <Card><Empty text="No structures yet" icon="layers" /></Card>}
      </>
    )}</Load>
  );
}

export function Components() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/salary-components"), []);
  const edit = (all, c) => ui.form({
    title: c ? "Edit component" : "New component", values: c || {},
    fields: [
      { k: "name", l: "Name", req: true }, { k: "code", l: "Code", req: true },
      { k: "category", l: "Category", t: "select", req: true, opts: [["earning", "Earning"], ["deduction", "Deduction"], ["employer_contribution", "Employer contribution"]], def: "earning" },
      { k: "calculationMethod", l: "Calculation", t: "select", req: true, opts: [["fixed", "Fixed amount"], ["percentage", "Percentage"], ["formula", "Formula"], ["statutory_percentage", "Statutory"], ["balancing", "Balancing"]], def: "fixed" },
      { k: "fixedAmount", l: "Monthly amount", t: "number", min: 0, show: (v) => v.calculationMethod === "fixed" },
      { k: "percentageValue", l: "Percent", t: "number", min: 0, show: (v) => v.calculationMethod === "percentage" },
      { k: "percentageOfComponentId", l: "Of component (blank = CTC)", t: "select", opts: all.filter((x) => x._id !== c?._id).map((x) => [x._id, x.name]), show: (v) => v.calculationMethod === "percentage" },
      { k: "formulaExpression", l: "Formula", s2: true, show: (v) => v.calculationMethod === "formula" },
      { k: "statutoryType", l: "Statutory type", t: "select", opts: ["NONE", "PF", "ESI", "PT", "LWF", "TDS"], def: "NONE" },
      { k: "isTaxable", l: "Taxable", t: "check" }, { k: "isProRata", l: "Pro-rate for unpaid days", t: "check" }, { k: "isActive", l: "Active", t: "check", def: true },
    ],
    onSave: async (v) => { Object.keys(v).forEach((k) => v[k] === "" && delete v[k]); if (c) await api.put(`/api/salary-components/${c._id}`, v); else await api.post("/api/salary-components", v); ui.toast("Saved"); q.reload(); },
  });
  return (
    <Load q={q}>{({ components }) => (
      <>
        <PageHead title="Salary Components" sub="Earnings, deductions and employer contributions"><Btn kind="p" icon="plus" onClick={() => edit(components)}>New component</Btn></PageHead>
        <DataTable name="components" rows={components} filters={[{ k: "category", l: "Category", opts: [["earning", "Earning"], ["deduction", "Deduction"], ["employer_contribution", "Employer contribution"]] }]}
          cols={[{ k: "name", l: "Name" }, { k: "code", l: "Code" }, { k: "category", l: "Category", v: (c) => L(c.category) }, { k: "calc", l: "Calculation", v: (c) => c.calculationMethod === "fixed" ? money(c.fixedAmount || 0) : c.calculationMethod === "percentage" ? `${c.percentageValue}%` : L(c.calculationMethod) }, { k: "isActive", l: "Status", r: (c) => <Badge s={c.isActive ? "Active" : "Inactive"} /> }]}
          actions={(c) => [{ label: "Edit", icon: "edit", fn: () => edit(components, c) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete component?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/salary-components/${c._id}`); q.reload(); } }) }]} />
      </>
    )}</Load>
  );
}

export function Loans() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/loans"), []);
  const add = async () => {
    const people = await employees();
    ui.form({
      title: "New loan / advance",
      fields: [{ k: "employeeId", l: "Employee", t: "select", req: true, opts: people }, { k: "type", l: "Type", t: "select", req: true, opts: ["loan", "advance"], def: "loan" }, { k: "principal", l: "Principal", t: "number", req: true, min: 1 }, { k: "emiAmount", l: "Monthly EMI", t: "number", req: true, min: 1 }, { k: "interestRatePercent", l: "Interest % per year", t: "number", def: 0, min: 0 }, { k: "startDate", l: "Start date", t: "date", req: true }, { k: "reason", l: "Reason", t: "textarea" }],
      onSave: async (v) => { await api.post("/api/loans", v); ui.toast("Saved"); q.reload(); },
    });
  };
  return (
    <>
      <PageHead title="Loans & Advances" sub="Recovered through payroll"><Btn kind="p" icon="plus" onClick={() => ui.run(add)}>New loan</Btn></PageHead>
      <Load q={q}>{({ loans }) => <DataTable name="loans" rows={loans}
        cols={[{ k: "name", l: "Employee", v: emp }, { k: "type", l: "Type", v: (l) => L(l.type) }, { k: "principal", l: "Principal", num: true, r: (l) => money(l.principal) }, { k: "emiAmount", l: "EMI", num: true, r: (l) => money(l.emiAmount) }, { k: "outstandingBalance", l: "Outstanding", num: true, r: (l) => money(l.outstandingBalance) }, { k: "status", l: "Status", r: (l) => <Badge s={l.status} /> }]}
        actions={(l) => (l.status === "active" ? ["closed", "cancelled"].map((s) => ({ label: s === "closed" ? "Close" : "Cancel", icon: "x", fn: () => ui.confirm({ title: `Mark as ${s}?`, yes: "Confirm", onYes: async () => { await api.patch(`/api/loans/${l._id}/status`, { status: s }); q.reload(); } }) })) : [])} />}</Load>
    </>
  );
}

export function Revisions() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/salary-revisions"), []);
  const add = async () => {
    const people = await employees();
    ui.form({
      title: "Propose salary revision",
      fields: [{ k: "employeeId", l: "Employee", t: "select", req: true, opts: people }, { k: "annualCTC", l: "New annual CTC", t: "number", req: true, min: 1 }, { k: "effectiveDate", l: "Effective date", t: "date", req: true }, { k: "reason", l: "Reason", t: "select", req: true, opts: ["increment", "promotion", "role_change", "location_change", "compensation_correction"].map((r) => [r, L(r)]) }, { k: "note", l: "Note", t: "textarea" }],
      onSave: async ({ employeeId, ...v }) => { await api.post(`/api/employees/${employeeId}/salary-revisions`, v); ui.toast("Revision proposed"); q.reload(); },
    });
  };
  const act = (r, action) => ui.confirm({ title: `${cap(action)} revision?`, input: "Note", yes: cap(action), onYes: async (note) => { await api.post(`/api/salary-revisions/${r._id}/${action}`, { note }); ui.toast("Done"); q.reload(); } });
  return (
    <>
      <PageHead title="Salary Revisions" sub="Increments and promotions"><Btn kind="p" icon="plus" onClick={() => ui.run(add)}>Propose revision</Btn></PageHead>
      <Load q={q}>{({ revisions }) => <DataTable name="revisions" rows={revisions}
        cols={[{ k: "name", l: "Employee", v: emp }, { k: "proposedAnnualCTC", l: "Proposed CTC", num: true, r: (r) => money(r.proposedAnnualCTC) }, { k: "effectiveDate", l: "Effective", r: (r) => fd(r.effectiveDate) }, { k: "reason", l: "Reason", v: (r) => L(r.reason) }, { k: "status", l: "Status", r: (r) => <Badge s={r.status} label={L(r.status)} /> }]}
        actions={(r) => (/pending/i.test(r.status) ? ["approve", "reject", "cancel"].map((a) => ({ label: cap(a), icon: a === "approve" ? "check" : "x", fn: () => act(r, a) })) : [])} />}</Load>
    </>
  );
}

export function Statutory() {
  const ui = useUI();
  const [year, setYear] = useState(fy());
  const q = useApi(async () => {
    const [r, s] = await Promise.all([api.get("/api/payroll/statutory/rules", { financialYear: year }), api.get("/api/payroll/statutory/tax-slabs", { financialYear: year })]);
    return { rules: r.rules, slabs: s.slabs.filter((x) => x.financialYear === year) };
  }, [year]);
  return (
    <>
      <PageHead title="Statutory Settings" sub="PF, ESI, PT, LWF and income-tax slabs">
        <select className="in" style={{ width: 140 }} value={year} onChange={(e) => setYear(e.target.value)}>{nextFy().map((y) => <option key={y}>{y}</option>)}</select>
        <Btn icon="plus" onClick={() => ui.confirm({ title: `Load default rates for ${year}?`, text: "Verify them against current government rules before using them in payroll.", yes: "Load defaults", onYes: async () => { const r = await api.post("/api/payroll/statutory/rules/seed", { financialYear: year }); ui.toast(r.message); q.reload(); } })}>Load defaults</Btn>
      </PageHead>
      <Load q={q}>{({ rules, slabs }) => (
        <>
          <DataTable key={year} name="statutory" rows={rules} emptyText="No rules for this year"
            cols={[{ k: "type", l: "Type" }, { k: "state", l: "State", v: (r) => r.state || "All" }, { k: "employeeRatePercent", l: "Employee %", num: true, v: (r) => r.employeeRatePercent ?? "—" }, { k: "employerRatePercent", l: "Employer %", num: true, v: (r) => r.employerRatePercent ?? "—" }, { k: "wageCeiling", l: "Wage ceiling", num: true, v: (r) => (r.wageCeiling ? money(r.wageCeiling) : "—") }, { k: "isVerified", l: "Verified", r: (r) => <Badge s={r.isVerified ? "Verified" : "Unverified"} /> }]}
            actions={(r) => [!r.isVerified && { label: "Mark verified", icon: "checkc", fn: () => ui.run(() => api.patch(`/api/payroll/statutory/rules/${r._id}`, { isVerified: true }), "Marked verified", q.reload) }, { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete rule?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/payroll/statutory/rules/${r._id}`); q.reload(); } }) }]} />
          <div className="grid g2 mt">{slabs.map((s) => (
            <Card key={s._id} title={`${cap(s.regime)} regime`} sub={`Standard deduction ${money(s.standardDeduction)} · cess ${s.cessPercent}%`} np>
              <table className="t"><tbody>{s.slabs.map((x) => <tr key={x.fromAmount}><td>{money(x.fromAmount)} – {x.toAmount == null ? "above" : money(x.toAmount)}</td><td className="right">{x.ratePercent}%</td></tr>)}</tbody></table>
            </Card>
          ))}</div>
        </>
      )}</Load>
    </>
  );
}

const SECTIONS = ["80C", "80D", "HRA", "HOME_LOAN_INTEREST", "NPS_80CCD1B", "OTHER"];

export function TaxDeclarations() {
  const q = useApi(() => api.get("/api/tax-declarations"), []);
  return (
    <>
      <PageHead title="Tax Declarations" sub="Regime and investment declarations submitted by employees" />
      <Load q={q}>{({ declarations }) => <DataTable name="declarations" rows={declarations} emptyText="No declarations submitted"
        cols={[{ k: "name", l: "Employee", v: emp }, { k: "financialYear", l: "Year" }, { k: "regime", l: "Regime", v: (d) => cap(d.regime) }, { k: "total", l: "Declared", num: true, v: (d) => sum(d.declaredDeductions || [], (x) => x.declaredAmount), r: (d) => money(sum(d.declaredDeductions || [], (x) => x.declaredAmount)) }, { k: "updatedAt", l: "Updated", r: (d) => fd(d.updatedAt) }]} />}</Load>
    </>
  );
}

export function MyTax() {
  const ui = useUI();
  const [year, setYear] = useState(fy());
  const q = useApi(() => api.get("/api/tax-declarations/my", { financialYear: year }), [year]);
  const edit = (d) => ui.form({
    title: `Tax declaration ${year}`, size: "lg",
    values: d ? { ...d, ...Object.fromEntries((d.declaredDeductions || []).map((x) => ["s_" + x.section, x.declaredAmount])) } : {},
    fields: [{ k: "regime", l: "Tax regime", t: "select", req: true, opts: [["new", "New regime"], ["old", "Old regime"]], def: "new", s2: true }, ...SECTIONS.map((s) => ({ k: "s_" + s, l: L(s) + " (₹)", t: "number", min: 0 })), { k: "previousEmployerIncome", l: "Previous employer income", t: "number", min: 0 }, { k: "previousEmployerTds", l: "Previous employer TDS", t: "number", min: 0 }, { k: "otherIncomeDeclared", l: "Other income", t: "number", min: 0 }],
    onSave: async (v) => {
      const declaredDeductions = SECTIONS.filter((s) => v["s_" + s] > 0).map((s) => ({ section: s, declaredAmount: v["s_" + s] }));
      await api.post("/api/tax-declarations/my", { financialYear: year, regime: v.regime, declaredDeductions, previousEmployerIncome: v.previousEmployerIncome || 0, previousEmployerTds: v.previousEmployerTds || 0, otherIncomeDeclared: v.otherIncomeDeclared || 0 });
      ui.toast("Declaration saved"); q.reload();
    },
  });
  return (
    <>
      <PageHead title="My Tax" sub="Choose a regime and declare investments">
        <select className="in" style={{ width: 140 }} value={year} onChange={(e) => setYear(e.target.value)}>{nextFy().map((y) => <option key={y}>{y}</option>)}</select>
      </PageHead>
      <Load q={q}>{({ declaration: d }) => (
        <Card title={`Declaration ${year}`} acts={<Btn kind="sm p" icon="edit" onClick={() => edit(d)}>{d ? "Edit" : "Declare"}</Btn>}>
          {d ? <dl className="dl"><dt>Regime</dt><dd>{cap(d.regime)}</dd>{(d.declaredDeductions || []).map((x) => <div key={x.section} style={{ display: "contents" }}><dt>{L(x.section)}</dt><dd>{money(x.declaredAmount)}</dd></div>)}</dl> : <Empty text="Nothing declared yet" icon="percent" />}
        </Card>
      )}</Load>
    </>
  );
}

export function Form16() {
  const ui = useUI();
  const q = useApi(() => api.get("/api/form16"), []);
  const gen = async () => {
    const people = await employees();
    ui.form({ title: "Generate Form 16", fields: [{ k: "employeeId", l: "Employee", t: "select", req: true, opts: people }, { k: "financialYear", l: "Financial year", t: "select", req: true, opts: nextFy(), def: fy() }], onSave: async ({ employeeId, financialYear }) => { await api.post(`/api/form16/${employeeId}/generate`, { financialYear }); ui.toast("Generated"); q.reload(); } });
  };
  return (
    <>
      <PageHead title="Form 16" sub="Annual tax certificates"><Btn kind="p" icon="plus" onClick={() => ui.run(gen)}>Generate</Btn></PageHead>
      <Load q={q}>{({ records }) => <DataTable name="form16" rows={records} emptyText="Nothing generated yet"
        cols={[{ k: "name", l: "Employee", v: emp }, { k: "financialYear", l: "Year" }, { k: "createdAt", l: "Generated", r: (r) => fd(r.createdAt) }]}
        actions={(r) => [{ label: "Download", icon: "download", fn: () => ui.run(() => download(`/api/form16/${r._id}/download`, `form16-${r.financialYear}.pdf`)) }]} />}</Load>
    </>
  );
}

export function Reports() {
  const [type, setType] = useState("payroll-register");
  const [period, setPeriod] = useState("");
  const types = useApi(() => api.get("/api/reports/payroll"), []);
  const q = useApi(() => api.get(`/api/reports/payroll/${type}`, period ? { period } : {}), [type, period]);
  const ui = useUI();
  const csv = (rows) => {
    const keys = Object.keys(rows[0]);
    const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
    const url = URL.createObjectURL(new Blob([[keys, ...rows.map((r) => keys.map((k) => r[k]))].map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `${type}.csv` }).click();
    URL.revokeObjectURL(url);
    ui.toast("Exported");
  };
  const rows = q.data?.rows || [];
  const keys = rows.length ? Object.keys(rows[0]).filter((k) => !/Id$/.test(k)) : [];
  return (
    <>
      <PageHead title="Payroll Reports" sub="Registers and statutory summaries">
        <select className="in" style={{ width: 200 }} value={type} onChange={(e) => setType(e.target.value)}>{(types.data?.reportTypes || [type]).map((t) => <option key={t} value={t}>{L(t)}</option>)}</select>
        <input type="month" className="in" style={{ width: 160 }} value={period} onChange={(e) => setPeriod(e.target.value)} />
        <Btn icon="download" onClick={() => rows.length && csv(rows)}>CSV</Btn>
      </PageHead>
      <Load q={q}>{() => <DataTable key={type + period} name={type} rows={rows.map((r, i) => ({ ...r, _id: String(i) }))} emptyText="No data for this report"
        cols={(keys.length ? keys : ["employeeName"]).map((k) => ({ k, l: L(k.replace(/([A-Z])/g, " $1")), num: typeof rows[0]?.[k] === "number" }))} />}</Load>
    </>
  );
}

export function Exports() {
  const ui = useUI();
  const [tab, setTab] = useState("bank");
  const q = useApi(async () => {
    const [bank, acc, runs] = await Promise.all([api.get("/api/payroll/exports/bank"), api.get("/api/payroll/exports/accounting"), api.get("/api/payroll/runs")]);
    return { bank: bank.payments, accounting: acc.entries, runs: runs.runs };
  }, []);
  const gen = (runs) => ui.form({
    title: tab === "bank" ? "Generate bank file" : "Generate accounting entry",
    fields: [{ k: "payrollRunId", l: "Payroll run (locked or published)", t: "select", req: true, s2: true, opts: runs.filter((r) => ["LOCKED", "PUBLISHED"].includes(r.status)).map((r) => [r._id, `${monthL(r.period)} · ${L(r.runType)}`]) }],
    onSave: async (v) => { await api.post(`/api/payroll/exports/${tab}`, v); ui.toast("Generated"); q.reload(); },
  });
  return (
    <Load q={q}>{(d) => (
      <>
        <PageHead title="Exports" sub="Bank payment files and accounting journals"><Btn kind="p" icon="plus" onClick={() => gen(d.runs)}>Generate</Btn></PageHead>
        <Tabs value={tab} onChange={setTab} tabs={[["bank", "Bank files", d.bank.length], ["accounting", "Accounting", d.accounting.length]]} />
        <DataTable key={tab} name={tab} rows={d[tab]} emptyText="Nothing generated yet"
          cols={[{ k: "run", l: "Run", v: (r) => monthL(d.runs.find((x) => x._id === (r.payrollRunId?._id || r.payrollRunId))?.period) }, { k: "createdAt", l: "Generated", r: (r) => fdt(r.createdAt) }, { k: "status", l: "Status", v: (r) => L(r.status) || "—" }]}
          actions={(r) => [{ label: "Download", icon: "download", fn: () => ui.run(() => download(`/api/payroll/exports/${tab}/${r._id}/download`, `${tab}-${r._id}.csv`)) }]} />
      </>
    )}</Load>
  );
}

export function Audit() {
  const q = useApi(() => api.get("/api/payroll/audit", { limit: 200 }), []);
  return (
    <>
      <PageHead title="Payroll Audit" sub="Who changed what, and when" />
      <Load q={q}>{({ logs }) => <DataTable name="audit" rows={logs} filters={[{ k: "entityType", l: "Entity", opts: [...new Set(logs.map((l) => l.entityType))] }]}
        cols={[{ k: "at", l: "When", r: (l) => fdt(l.at) }, { k: "actorName", l: "By" }, { k: "action", l: "Action", v: (l) => L(l.action) }, { k: "entityType", l: "Entity" }, { k: "reason", l: "Reason", v: (l) => l.reason || "—" }]} />}</Load>
    </>
  );
}

export function PayrollSettings() {
  const ui = useUI();
  const q = useApi(async () => {
    const [c, g] = await Promise.all([api.get("/api/payroll/configuration"), api.get("/api/payroll/groups")]);
    return { config: c.configuration || {}, groups: g.groups };
  }, []);
  const edit = (c) => ui.form({
    title: "Payroll configuration", size: "lg", values: c,
    fields: [
      { k: "legalEntityName", l: "Legal entity name", req: true }, { k: "payrollEntityName", l: "Payroll entity name", req: true },
      { k: "payDayOfMonth", l: "Pay day of month", t: "number", req: true, min: 1, max: 31 }, { k: "cutOffDayOfMonth", l: "Cut-off day", t: "number", req: true, min: 1, max: 31 },
      { k: "workingDaysPerWeek", l: "Working days per week", t: "number", req: true, min: 1, max: 7, def: 5 }, { k: "currency", l: "Currency", req: true, def: "INR" },
      { k: "financialYearStartMonth", l: "Financial year starts (month)", t: "number", min: 1, max: 12, def: 4 }, { k: "taxYearStartMonth", l: "Tax year starts (month)", t: "number", min: 1, max: 12, def: 4 },
      { k: "timezone", l: "Timezone", def: "Asia/Kolkata" }, { k: "decimalPlaces", l: "Decimal places", t: "number", min: 0, max: 2, def: 0 },
    ],
    onSave: async (v) => { await api.put("/api/payroll/configuration", { ...v, frequency: "monthly", roundingRule: "nearest", weekends: c.weekends?.length ? c.weekends : [0, 6] }); ui.toast("Saved"); q.reload(); },
  });
  const group = (g) => ui.form({ title: g ? "Edit group" : "New payroll group", values: g || {}, fields: [{ k: "name", l: "Name", req: true, s2: true }, { k: "description", l: "Description", t: "textarea" }], onSave: async (v) => { if (g) await api.put(`/api/payroll/groups/${g._id}`, v); else await api.post("/api/payroll/groups", v); ui.toast("Saved"); q.reload(); } });
  return (
    <>
      <PageHead title="Payroll Settings" sub="Entity, pay cycle and groups" />
      <Load q={q}>{({ config: c, groups }) => (
        <div className="grid g2">
          <Card title="Configuration" acts={<div className="row"><Badge s={c.isComplete ? "Complete" : "Incomplete"} /><Btn kind="sm" icon="edit" onClick={() => edit(c)}>Edit</Btn></div>}>
            <dl className="dl"><dt>Legal entity</dt><dd>{c.legalEntityName || "—"}</dd><dt>Pay day</dt><dd>{c.payDayOfMonth || "—"}</dd><dt>Cut-off day</dt><dd>{c.cutOffDayOfMonth || "—"}</dd><dt>Working days / week</dt><dd>{c.workingDaysPerWeek || "—"}</dd><dt>Currency</dt><dd>{c.currency || "—"}</dd></dl>
          </Card>
          <Card title="Payroll groups" np acts={<Btn kind="sm" icon="plus" onClick={() => group()}>Add</Btn>}>
            {groups.length ? <div className="list">{groups.map((g) => <div className="li" key={g._id}><div className="x"><b>{g.name}</b><span>{g.description}</span></div><Btn kind="sm" icon="edit" onClick={() => group(g)} /><Btn kind="sm d" icon="trash" onClick={() => ui.confirm({ title: "Delete group?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/payroll/groups/${g._id}`); q.reload(); } })} /></div>)}</div> : <Empty text="No groups" />}
          </Card>
        </div>
      )}</Load>
    </>
  );
}

export function Payslips({ mine }) {
  const ui = useUI();
  const q = useApi(() => api.get(mine ? "/api/payslips/my" : "/api/payslips"), [mine]);
  const view = async (p) => {
    const { payslip: s } = await api.get(`/api/payslips/${p._id}`);
    const lines = (list) => (list || []).map((x) => `${x.name} ${money(x.amount)}`).join(", ") || "—";
    ui.confirm({ title: `${s.payslipNumber} · ${monthL(s.period)}`, text: `Earnings: ${lines(s.earnings)}. Deductions: ${lines(s.deductions)}. Gross ${money(s.grossPay)}, deductions ${money(s.totalDeductions)}, net ${money(s.netPay)}.`, yes: "Close", onYes: () => {} });
  };
  return (
    <>
      <PageHead title={mine ? "My Payslips" : "Payslips"} sub={mine ? "Published payslips" : "Generate them from a locked payroll run"} />
      <Load q={q}>{({ payslips }) => <DataTable name="payslips" rows={payslips} emptyText="No payslips yet"
        cols={[...(mine ? [] : [{ k: "name", l: "Employee", v: (p) => p.employeeSnapshot?.name || emp(p) }]), { k: "payslipNumber", l: "Number" }, { k: "period", l: "Month", r: (p) => monthL(p.period) }, { k: "netPay", l: "Net pay", num: true, r: (p) => money(p.netPay) }, { k: "status", l: "Status", r: (p) => <Badge s={p.status} label={L(p.status)} /> }]}
        actions={(p) => [
          { label: "View", icon: "eye", fn: () => ui.run(() => view(p)) },
          { label: "Download PDF", icon: "download", fn: () => ui.run(() => download(`/api/payslips/${p._id}/download`, `${p.payslipNumber || "payslip"}.pdf`)) },
          !mine && !/^published$/i.test(p.status) && { label: "Publish", icon: "send", fn: () => ui.run(() => api.post(`/api/payslips/${p._id}/publish`), "Published", q.reload) },
          !mine && /^published$/i.test(p.status) && { label: "Unpublish", icon: "x", fn: () => ui.run(() => api.post(`/api/payslips/${p._id}/unpublish`), "Unpublished", q.reload) },
        ]} />}</Load>
    </>
  );
}
export const MyPayslips = () => <Payslips key="mine" mine />;
