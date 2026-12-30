import { useState } from "react";
import { api } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { Badge, Btn, Card, Empty, Load, PageHead, Menu, Tabs, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fdt, personParts } from "../../lib.js";

const TYPES = ["text", "email", "phone", "textarea", "dropdown", "checkbox", "radio", "date", "number"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** One line per field: Label | type | required | option1, option2 */
const toText = (fields = []) => [...fields].sort((a, b) => a.order - b.order).map((f) => [f.label, f.type, f.required ? "required" : "", (f.options || []).join(", ")].join(" | ").replace(/[ |]+$/, "")).join("\n");
function fromText(text, existing = []) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line, order) => {
    const [label, type = "text", req = "", opts = ""] = line.split("|").map((s) => s.trim());
    if (!TYPES.includes(type || "text")) throw new Error(`Unknown field type "${type}" on line ${order + 1}`);
    const old = existing.find((f) => f.label === label);
    return { id: old?.id || "f" + Math.random().toString(36).slice(2, 9), type: type || "text", label, required: req.toLowerCase() === "required", options: opts ? opts.split(",").map((o) => o.trim()) : [], order, placeholder: old?.placeholder || "" };
  });
}
const DEFAULT_FIELDS = "Full name | text | required\nEmail | email | required\nPhone | phone\nMessage | textarea";

function FormsPage({ base, title, publicPath, appointment }) {
  const ui = useUI();
  const { options: people } = usePeople();
  const [tab, setTab] = useState("forms");
  const q = useApi(async () => {
    const [f, s] = await Promise.all([api.get(base), api.get(`${base}/submissions`, { limit: 100 })]);
    return { forms: f.forms, submissions: s.submissions };
  }, [base]);

  const edit = (form) => {
    const week = form?.availability?.weeklySchedule?.filter((d) => d.enabled) || [];
    ui.form({
      title: form ? "Edit form" : "New form", size: "lg",
      fields: [
        { k: "name", l: "Internal name", req: true }, { k: "title", l: "Public title", req: true },
        { k: "description", l: "Description", t: "textarea" },
        { k: "fieldsText", l: "Fields (one per line: Label | type | required | options)", t: "textarea", req: true, def: DEFAULT_FIELDS, hint: "Types: " + TYPES.join(", ") },
        { k: "submitButtonText", l: "Button text" }, { k: "successMessage", l: "Success message" },
        ...(appointment ? [
          { k: "days", l: "Available days", t: "multi", opts: DAYS.map((d, i) => [String(i), d]), def: ["1", "2", "3", "4", "5"] },
          { k: "startTime", l: "From", t: "time", def: "10:00" }, { k: "endTime", l: "To", t: "time", def: "18:00" },
          { k: "slotDurationMinutes", l: "Slot length (minutes)", t: "number", def: 30, min: 5 },
          { k: "bookingWindowDays", l: "Bookable days ahead", t: "number", def: 30, min: 1 },
        ] : []),
      ],
      values: form ? {
        ...form, fieldsText: toText(form.fields), submitButtonText: form.design?.submitButtonText, successMessage: form.design?.successMessage,
        ...(appointment ? { days: week.map((d) => String(d.dayOfWeek)), startTime: week[0]?.startTime, endTime: week[0]?.endTime, slotDurationMinutes: form.availability?.slotDurationMinutes, bookingWindowDays: form.availability?.bookingWindowDays } : {}),
      } : {},
      onSave: async (v) => {
        const body = { name: v.name, title: v.title, description: v.description || "", fields: fromText(v.fieldsText, form?.fields), design: { ...(form?.design || {}), ...(v.submitButtonText ? { submitButtonText: v.submitButtonText } : {}), ...(v.successMessage ? { successMessage: v.successMessage } : {}) } };
        if (appointment) body.availability = { ...(form?.availability || {}), slotDurationMinutes: v.slotDurationMinutes, bookingWindowDays: v.bookingWindowDays, weeklySchedule: DAYS.map((_, i) => ({ dayOfWeek: i, startTime: v.startTime, endTime: v.endTime, enabled: (v.days || []).includes(String(i)) })) };
        if (form) await api.put(`${base}/${form._id}`, body);
        else { const r = await api.post(base, body); await api.put(`${base}/${r.form._id}`, body); }
        ui.toast("Form saved"); q.reload();
      },
    });
  };
  const link = (f) => `${window.location.origin}${publicPath}/${f._id}`;
  const convert = (ids) => ui.form({
    title: "Convert to leads", fields: [{ k: "owner", l: "Lead owner", t: "select", req: true, opts: people, s2: true }],
    onSave: async ({ owner }) => { const r = await api.post(`${base}/submissions/bulk-convert-to-leads`, { submissionIds: ids, ...personParts(owner) }); ui.toast(r.message); q.reload(); },
  });
  const reschedule = async (s) => {
    const form = q.data.forms.find((f) => f._id === (s.appointmentFormId || s.formId));
    const { slots } = await api.get(`${base}/${form?._id || s.appointmentFormId}/availability`);
    ui.form({
      title: "Reschedule booking", fields: [{ k: "slot", l: "New time", t: "select", req: true, s2: true, opts: slots.map((x, i) => [String(i), fdt(x.startAt)]) }],
      onSave: async ({ slot }) => { await api.post(`${base}/submissions/${s._id}/reschedule`, { selectedSlot: slots[Number(slot)] }); ui.toast("Rescheduled"); q.reload(); },
    });
  };

  return (
    <>
      <PageHead title={title} sub="Capture enquiries and turn them into leads">
        <Btn kind="p" icon="plus" onClick={() => edit(null)}>New form</Btn>
      </PageHead>
      <Load q={q}>{({ forms, submissions }) => (
        <>
          <Tabs value={tab} onChange={setTab} tabs={[["forms", "Forms", forms.length], ["subs", appointment ? "Bookings" : "Submissions", submissions.length]]} />
          {tab === "forms" ? (forms.length ? <div className="grid g3">{forms.map((f) => (
            <Card key={f._id} title={f.name} acts={<Menu items={[
              { label: "Edit", icon: "edit", fn: () => edit(f) },
              { label: f.status === "published" ? "Unpublish" : "Publish", icon: "globe", fn: () => ui.run(() => api.patch(`${base}/${f._id}/publish`), "Updated", q.reload) },
              { label: "Duplicate", icon: "copy", fn: () => ui.run(() => api.post(`${base}/${f._id}/duplicate`), "Duplicated", q.reload) },
              { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete form?", danger: true, yes: "Delete", onYes: async () => { await api.del(`${base}/${f._id}`); q.reload(); } }) },
            ]} />}>
              <p className="muted" style={{ marginTop: 0 }}>{f.title}</p>
              <div className="row"><Badge s={f.status} /><span className="sp" /><span className="muted">{f.stats?.submissions || 0} submissions · {f.stats?.views || 0} views</span></div>
              {f.status === "published" ? <div className="row mt"><Btn kind="sm" icon="link" onClick={() => navigator.clipboard.writeText(link(f)).then(() => ui.toast("Link copied"))}>Copy link</Btn><Btn kind="sm" icon="eye" onClick={() => window.open(link(f), "_blank", "noopener")}>Open</Btn></div> : null}
            </Card>
          ))}</div> : <Card><Empty text="No forms yet" icon="note" /></Card>) : (
            <DataTable name="submissions" rows={submissions}
              filters={[{ k: "formName", l: "Form", opts: [...new Set(submissions.map((s) => s.formName).filter(Boolean))] }]}
              bulk={[{ label: "Convert to leads", icon: "swap", fn: (ids, clear) => { convert(ids); clear(); } }, { label: "Delete", icon: "trash", danger: true, fn: (ids, clear) => ui.confirm({ title: `Delete ${ids.length} entries?`, danger: true, yes: "Delete", onYes: async () => { await api.post(`${base}/submissions/bulk-delete`, { submissionIds: ids }); clear(); q.reload(); } }) }]}
              cols={[
                { k: "name", l: "Name" }, { k: "email", l: "Email" }, { k: "formName", l: "Form" },
                ...(appointment ? [{ k: "slot", l: "Booked for", v: (s) => s.bookedSlot?.startAt || "", r: (s) => fdt(s.bookedSlot?.startAt) }, { k: "status", l: "Status", r: (s) => <Badge s={s.status} /> }] : []),
                { k: "submittedAt", l: "Received", r: (s) => fdt(s.submittedAt || s.createdAt) },
                { k: "convertedToLead", l: "Lead", v: (s) => (s.convertedToLead ? "Converted" : "—"), r: (s) => s.convertedToLead ? <Badge s="Converted" /> : "—" },
              ]}
              actions={(s) => [
                { label: "View answers", icon: "eye", fn: () => ui.confirm({ title: s.name || "Submission", text: Object.entries(s.data || {}).map(([k, v]) => `${s.formFields?.find((f) => f.id === k)?.label || k}: ${v}`).join("  •  "), yes: "Close", onYes: () => {} }) },
                !s.convertedToLead && { label: "Convert to lead", icon: "swap", fn: () => convert([s._id]) },
                appointment && s.status !== "cancelled" && { label: "Reschedule", icon: "cal", fn: () => ui.run(() => reschedule(s)) },
                appointment && s.status !== "cancelled" && { label: "Cancel booking", icon: "x", fn: () => ui.confirm({ title: "Cancel booking?", danger: true, yes: "Cancel booking", onYes: async () => { await api.post(`${base}/submissions/${s._id}/cancel`); q.reload(); } }) },
                { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete entry?", danger: true, yes: "Delete", onYes: async () => { await api.del(`${base}/submissions/${s._id}`); q.reload(); } }) },
              ]} />
          )}
        </>
      )}</Load>
    </>
  );
}

export const WebsiteForms = () => <FormsPage key="w" base="/api/forms" title="Website Forms" publicPath="/f" />;
export const Appointments = () => <FormsPage key="a" base="/api/appointment-forms" title="Appointments" publicPath="/book" appointment />;
