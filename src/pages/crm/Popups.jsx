import { useState } from "react";
import { api, API_URL } from "../../api/client.js";
import { useApi, usePeople } from "../../hooks.js";
import { Badge, Btn, Card, Kpi, Load, PageHead, Tabs, useUI } from "../../components/ui.jsx";
import { DataTable } from "../../components/table.jsx";
import { cap, fdt, personParts } from "../../lib.js";

const block = (popup, type) => popup?.content?.blocks?.find((b) => b.type === type);

export default function Popups() {
  const ui = useUI();
  const { options: people } = usePeople();
  const [tab, setTab] = useState("popups");
  const q = useApi(async () => {
    const [meta, list, subs, stats, templates, settings] = await Promise.all([
      api.get("/api/popup-forms/meta"), api.get("/api/popup-forms", { limit: 100 }), api.get("/api/popup-forms/submissions", { limit: 100 }),
      api.get("/api/popup-forms/analytics").catch(() => null), api.get("/api/popup-forms/templates").catch(() => ({ templates: [] })), api.get("/api/popup-forms/settings").catch(() => null),
    ]);
    return { meta, popups: list.popups, subs: subs.submissions, stats, templates: templates.templates || [], settings };
  }, []);

  const create = ({ meta, templates }) => ui.form({
    title: "New popup",
    fields: [
      { k: "name", l: "Name", req: true, s2: true },
      { k: "templateId", l: "Start from template", t: "select", s2: true, opts: templates.map((t) => [t._id, t.name]) },
      { k: "type", l: "Type", t: "select", opts: meta.enums.popupTypes.map((t) => [t, meta.popupTypeLabels[t] || cap(t)]), show: (v) => !v.templateId, def: "lead_capture" },
    ],
    onSave: async (v) => {
      if (v.templateId) await api.post(`/api/popup-forms/templates/${v.templateId}/create`, { name: v.name });
      else await api.post("/api/popup-forms", { name: v.name, type: v.type });
      ui.toast("Popup created"); q.reload();
    },
  });

  const edit = async (row, meta) => {
    const { popup } = await api.get(`/api/popup-forms/${row._id}`);
    ui.form({
      title: "Edit popup", sub: popup.name,
      fields: [
        { k: "name", l: "Name", req: true, s2: true },
        { k: "heading", l: "Heading", s2: true }, { k: "text", l: "Body text", t: "textarea" }, { k: "button", l: "Button label" }, { k: "buttonUrl", l: "Button link URL", ph: "https://" },
        { k: "trigger", l: "Show when", t: "select", req: true, opts: meta.enums.triggerTypes.map((t) => [t, cap(t)]) },
        { k: "delay", l: "Trigger value (seconds / % / visits)", t: "number", min: 0 },
        { k: "bgColor", l: "Background colour", t: "color" }, { k: "accentColor", l: "Accent colour", t: "color" },
        { k: "successMessage", l: "Success message", t: "textarea" },
      ],
      values: {
        name: popup.name, heading: block(popup, "heading")?.text, text: block(popup, "text")?.text,
        button: block(popup, "button")?.text, buttonUrl: block(popup, "button")?.url,
        trigger: popup.displayRules?.trigger, delay: popup.displayRules?.triggerConfig?.value,
        bgColor: popup.design?.bgColor, accentColor: popup.design?.accentColor, successMessage: popup.success?.message,
      },
      onSave: async (v) => {
        const blocks = [...(popup.content?.blocks || [])];
        const put = (type, patch) => {
          if (!Object.values(patch).some(Boolean)) return;
          const i = blocks.findIndex((b) => b.type === type);
          if (i >= 0) blocks[i] = { ...blocks[i], ...patch };
          else blocks.push({ id: type + Date.now(), type, ...patch });
        };
        put("heading", { text: v.heading });
        put("text", { text: v.text });
        if (v.button) put("button", { text: v.button, url: v.buttonUrl || "", ...(v.buttonUrl ? { action: "url" } : {}) });
        await api.put(`/api/popup-forms/${popup._id}`, {
          name: v.name, content: { ...popup.content, blocks },
          displayRules: { ...popup.displayRules, trigger: v.trigger, triggerConfig: { ...popup.displayRules?.triggerConfig, value: v.delay || 0 } },
          design: { ...popup.design, bgColor: v.bgColor, accentColor: v.accentColor },
          success: { ...popup.success, message: v.successMessage },
        });
        ui.toast("Popup saved"); q.reload();
      },
    });
  };
  const publish = async (p) => {
    try { await api.post(`/api/popup-forms/${p._id}/publish`); ui.toast("Published"); q.reload(); }
    catch (e) { ui.toast(e.data?.issues?.map((i) => i.message).join("; ") || e.message, "bad"); }
  };

  return (
    <Load q={q}>{(d) => {
      const snippet = d.meta.publicKey ? `<script src="${API_URL}/api/public/popup-forms/popup.js" data-key="${d.meta.publicKey}" async></script>` : "";
      return (
        <>
          <PageHead title="Popup Forms" sub="Website popups, targeting and submissions"><Btn kind="p" icon="plus" onClick={() => create(d)}>New popup</Btn></PageHead>
          {d.stats ? <div className="kpis">
            <Kpi label="Views" value={d.stats.kpis.views} icon="eye" /><Kpi label="Interactions" value={d.stats.kpis.interactions} icon="hand" />
            <Kpi label="Submissions" value={d.stats.kpis.submissions} icon="checkc" /><Kpi label="Conversion" value={d.stats.kpis.conversionRate + "%"} icon="percent" />
          </div> : null}
          <Tabs value={tab} onChange={setTab} tabs={[["popups", "Popups", d.popups.length], ["subs", "Submissions", d.subs.length], ["install", "Install"]]} />
          {tab === "popups" ? (
            <DataTable name="popups" rows={d.popups} filters={[{ k: "status", l: "Status", opts: d.meta.enums.popupStatuses }]}
              cols={[
                { k: "name", l: "Popup" }, { k: "type", l: "Type", v: (p) => d.meta.popupTypeLabels[p.type] || cap(p.type) },
                { k: "status", l: "Status", r: (p) => <Badge s={p.status} /> },
                { k: "views", l: "Views", num: true, v: (p) => p.stats?.views || 0 }, { k: "submissions", l: "Submissions", num: true, v: (p) => p.stats?.submissions || 0 },
              ]}
              actions={(p) => [
                { label: "Edit", icon: "edit", fn: () => ui.run(() => edit(p, d.meta)) },
                p.status !== "archived" && (p.status !== "published" || p.hasUnpublishedChanges) && { label: "Publish", icon: "globe", fn: () => publish(p) },
                p.status === "published" && { label: "Pause", icon: "pause", fn: () => ui.run(() => api.post(`/api/popup-forms/${p._id}/pause`), "Paused", q.reload) },
                { label: "Duplicate", icon: "copy", fn: () => ui.run(() => api.post(`/api/popup-forms/${p._id}/duplicate`), "Duplicated", q.reload) },
                { label: p.status === "archived" ? "Unarchive" : "Archive", icon: "folder", fn: () => ui.run(() => api.post(`/api/popup-forms/${p._id}/${p.status === "archived" ? "unarchive" : "archive"}`), "Updated", q.reload) },
                { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete popup?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/popup-forms/${p._id}`); q.reload(); } }) },
              ]} />
          ) : null}
          {tab === "subs" ? (
            <DataTable name="popup-submissions" rows={d.subs}
              cols={[
                { k: "name", l: "Name", v: (s) => s.name || s.data?.name || "—" }, { k: "email", l: "Email", v: (s) => s.email || "—" },
                { k: "popupName", l: "Popup", v: (s) => s.popupName || s.popup?.name || "—" }, { k: "createdAt", l: "Received", r: (s) => fdt(s.createdAt || s.submittedAt) },
              ]}
              actions={(s) => [
                !s.leadId && { label: "Create lead", icon: "swap", fn: () => ui.form({ title: "Create lead", fields: [{ k: "a", l: "Lead owner", t: "select", req: true, opts: people, s2: true }], onSave: async ({ a }) => { await api.post(`/api/popup-forms/submissions/${s._id}/create-lead`, personParts(a, "assigneeId", "assigneeModel")); ui.toast("Lead created"); q.reload(); } }) },
                { label: "Delete", icon: "trash", danger: true, fn: () => ui.confirm({ title: "Delete submission?", danger: true, yes: "Delete", onYes: async () => { await api.del(`/api/popup-forms/submissions/${s._id}`); q.reload(); } }) },
              ]} />
          ) : null}
          {tab === "install" ? (
            <Card title="Install on your website" sub="paste before </body>">
              <textarea className="in" readOnly value={snippet} style={{ width: "100%", height: 80, padding: 10, fontFamily: "var(--mono)" }} />
              <Btn icon="copy" onClick={() => navigator.clipboard.writeText(snippet).then(() => ui.toast("Snippet copied"))}>Copy snippet</Btn>
              <p className="muted">Published popups appear on any site that includes this script.</p>
            </Card>
          ) : null}
        </>
      );
    }}</Load>
  );
}
