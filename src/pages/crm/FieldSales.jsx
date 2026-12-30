import { api } from "../../api/client.js";
import { getPosition } from "../../api/geo.js";
import { useApi } from "../../hooks.js";
import { useAuth } from "../../auth.jsx";
import { Badge, Btn, Load, PageHead, Who, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { fdt, isoDT } from "../../lib.js";

const fieldLocation = async () => {
  const p = await getPosition();
  return p.error ? { state: p.error } : { state: "captured", latitude: p.latitude, longitude: p.longitude, accuracy: p.accuracy };
};
/** Allowed next steps, mirroring the backend's transition table. */
const NEXT = {
  Planned: [["confirm", "Confirm"], ["start", "Start travel"], ["cancel", "Cancel"], ["no-show", "Mark no-show"]],
  Confirmed: [["start", "Start travel"], ["check-in", "Check in"], ["cancel", "Cancel"], ["no-show", "Mark no-show"]],
  "On Route": [["check-in", "Check in"], ["cancel", "Cancel"]],
  "Checked In": [["meeting", "Start meeting"], ["check-out", "Check out"]],
  "In Meeting": [["check-out", "Check out"]],
  "Checked Out": [["complete", "Complete"]],
};

export default function FieldSales() {
  const ui = useUI();
  const { can } = useAuth();
  const q = useApi(async () => {
    const [options, visits] = await Promise.all([api.get("/api/field-sales/options"), api.get("/api/field-sales/visits", { limit: 100 })]);
    return { options, visits };
  }, []);

  const schedule = async (options, v) => {
    const kinds = Object.entries(options.crmPermissions || {}).filter(([, ok]) => ok).map(([k]) => k);
    const lists = v ? [] : await Promise.all(kinds.map((k) => api.get(`/api/field-sales/records/${k}`).then((rows) => rows.map((r) => ({ ...r, kind: k }))).catch(() => [])));
    const records = lists.flat();
    ui.form({
      title: v ? "Reschedule visit" : "Schedule visit",
      fields: [
        ...(v ? [] : [{ k: "record", l: "Customer", t: "select", req: true, s2: true, opts: records.map((r) => [`${r.kind}:${r.id}`, `${r.kind} · ${r.name}${r.company ? " (" + r.company + ")" : ""}`]) }]),
        { k: "owner", l: "Salesperson", t: "select", req: true, opts: options.people.map((p) => [`${p.model}:${p.id}`, p.name]) },
        { k: "purpose", l: "Purpose", req: true },
        { k: "scheduledStart", l: "Start", t: "datetime", req: true }, { k: "scheduledEnd", l: "End", t: "datetime", req: true },
        { k: "address", l: "Customer address", t: "textarea", req: !v, hint: v ? "" : "Required" },
        { k: "notes", l: "Notes", t: "textarea" },
        ...(v ? [{ k: "reason", l: "Reason for change", req: true, s2: true }] : []),
      ],
      values: v ? { ...v, owner: `${v.ownerModel}:${v.ownerId}`, scheduledStart: isoDT(v.scheduledStart), scheduledEnd: isoDT(v.scheduledEnd) } : {},
      onSave: async ({ record, owner, ...rest }) => {
        const [ownerModel, ownerId] = owner.split(":");
        if (v) await api.put(`/api/field-sales/visits/${v._id}`, { ...rest, ownerModel, ownerId, version: v.version });
        else {
          const [recordModel, recordId] = record.split(":");
          await api.post("/api/field-sales/visits", { ...rest, recordModel, recordId, ownerModel, ownerId });
        }
        ui.toast("Visit saved"); q.reload();
      },
    });
  };

  const act = (options, v, action, label) => {
    const send = async (extra = {}) => {
      await api.post(`/api/field-sales/visits/${v._id}/${action}`, { version: v.version, location: await fieldLocation(), ...extra });
      ui.toast(`${label}: done`); q.reload();
    };
    if (action === "check-out")
      return ui.form({
        title: "Check out", sub: v.customerName,
        fields: [{ k: "outcome", l: "Outcome", t: "select", req: true, opts: options.outcomes, s2: true }, { k: "notes", l: "Visit notes", t: "textarea" }, { k: "nextAction", l: "Next action", s2: true }, { k: "nextFollowupAt", l: "Follow-up date", t: "datetime" }],
        onSave: send,
      });
    if (action === "cancel" || action === "no-show") return ui.confirm({ title: label + "?", input: "Reason", required: true, yes: label, onYes: (reason) => send({ reason }) });
    return ui.run(() => send());
  };

  return (
    <Load q={q}>{({ options, visits }) => (
      <>
        <PageHead title="Field Sales Tracking" sub={`${visits.total} visits`}>
          {can("fieldSales", "write") ? <Btn kind="p" icon="plus" onClick={() => ui.run(() => schedule(options))}>Schedule visit</Btn> : null}
        </PageHead>
        <DataTable name="visits" rows={visits.rows} filters={[{ k: "status", l: "Status", opts: options.statuses }, { k: "outcome", l: "Outcome", opts: options.outcomes }]}
          cols={[
            { k: "customerName", l: "Customer", r: (v) => <Who name={v.customerName} sub={v.visitNumber} /> },
            { k: "purpose", l: "Purpose" }, { k: "ownerName", l: "Salesperson" },
            { k: "scheduledStart", l: "Scheduled", r: (v) => fdt(v.scheduledStart) },
            { k: "status", l: "Status", r: (v) => <Badge s={v.status} /> },
            { k: "outcome", l: "Outcome", v: (v) => v.outcome || "—" },
          ]}
          actions={(v) => [
            ...(NEXT[v.status] || []).map(([a, l]) => ({ label: l, icon: a === "cancel" ? "x" : "check", fn: () => act(options, v, a, l) })),
            ["Planned", "Confirmed"].includes(v.status) && { label: "Reschedule", icon: "edit", fn: () => ui.run(() => schedule(options, v)) },
            { label: "Open in Maps", icon: "map", fn: () => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.address || "")}`, "_blank", "noopener") },
          ]} />
      </>
    )}</Load>
  );
}
