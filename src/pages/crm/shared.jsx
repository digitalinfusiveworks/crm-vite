import { api } from "../../api/client.js";
import { iso, personParts } from "../../lib.js";

export const LEAD_STATUSES = ["Assigned", "Not Contacted", "Attempted to Contact", "Contacted", "Follow-up Scheduled", "Contact in Future", "Interested", "Pre-Qualified", "Qualified", "Not Qualified", "Duplicate", "Junk Lead", "Lost Lead", "Converted"];
export const LEAD_SOURCES = ["Website (Organic)", "Website (Direct)", "Contact Form", "Google Ads", "Meta Ads", "LinkedIn Ads", "YouTube Ads", "Facebook", "Instagram", "LinkedIn", "WhatsApp", "Chat / Live Chat", "SEO (Organic Search)", "Email Marketing", "Cold Call", "Cold Email", "Business Development", "Walk-in Customer", "Customer Referral", "Employee Referral", "Partner Referral", "Trade Show / Expo", "Seminar / Webinar", "Offline Advertisement", "Public Relations", "Web Research", "Purchased Database", "Data Import", "Online Store", "Marketplace", "Existing Customer", "Other"];
export const TEMPS = ["Hot", "Warm", "Cold"];
export const STAGES = [{ k: "lead", l: "Lead", c: "var(--s1)" }, { k: "qual", l: "Qualified", c: "var(--s7)" }, { k: "prop", l: "Proposal", c: "var(--s4)" }, { k: "neg", l: "Negotiation", c: "var(--s2)" }, { k: "won", l: "Won", c: "var(--s6)" }, { k: "lost", l: "Lost", c: "var(--s8)" }];
export const stageL = (k) => STAGES.find((s) => s.k === k)?.l || k;
export const personValue = (r) => (r?.ownerId ? `${r.ownerModel}:${r.ownerId}` : "");

export function leadForm(ui, people, lead, done) {
  ui.form({
    title: lead ? "Edit lead" : "Add lead",
    fields: [
      { k: "name", l: "Full name", req: true }, { k: "title", l: "Job title" }, { k: "company", l: "Company" }, { k: "industry", l: "Industry" },
      { k: "email", l: "Email", t: "email" }, { k: "phone", l: "Phone", t: "tel" }, { k: "countryIso", l: "Phone country (ISO)", def: "IN" }, { k: "city", l: "City" },
      { k: "source", l: "Lead source", t: "select", opts: LEAD_SOURCES }, { k: "status", l: "Status", t: "select", opts: LEAD_STATUSES.filter((s) => s !== "Converted" || lead?.status === "Converted"), def: "Assigned" },
      { k: "owner", l: "Lead owner", t: "select", opts: people }, { k: "value", l: "Expected value (₹)", t: "number", min: 0 },
      { k: "temperature", l: "Rating", t: "select", opts: TEMPS },
      { k: "notes", l: "Notes", t: "textarea" },
    ],
    values: lead ? { ...lead, city: lead.address?.city, owner: personValue(lead) } : {},
    onSave: async ({ owner, city, ...v }) => {
      const body = { ...v, ...personParts(owner), address: { ...(lead?.address || {}), city }, value: v.value === "" ? 0 : v.value, temperature: v.temperature || null };
      if (!body.status || body.status === "Converted") delete body.status;
      if (lead) await api.put(`/api/leads/${lead._id}`, body);
      else await api.post("/api/leads", body);
      ui.toast(lead ? "Lead updated" : "Lead added");
      done?.();
    },
  });
}

export function dealForm(ui, people, deal, done) {
  ui.form({
    title: deal ? "Edit deal" : "New deal",
    fields: [
      { k: "dealName", l: "Deal name", req: true, s2: true }, { k: "company", l: "Company", req: true }, { k: "contactName", l: "Contact name" },
      { k: "contactEmail", l: "Contact email", t: "email" }, { k: "contactPhone", l: "Contact phone", t: "tel" }, { k: "contactCountryIso", l: "Phone country (ISO)", def: "IN" },
      { k: "value", l: "Deal value (₹)", t: "number", min: 0 }, { k: "stage", l: "Stage", t: "select", req: true, opts: STAGES.map((s) => [s.k, s.l]), def: "lead" },
      { k: "segment", l: "Segment", t: "select", opts: ["Enterprise", "Mid-market", "SMB"] }, { k: "expectedClose", l: "Expected close", t: "date" },
      { k: "owner", l: "Deal owner", t: "select", opts: people }, { k: "notes", l: "Notes", t: "textarea" },
    ],
    values: deal ? { ...deal, owner: personValue(deal), expectedClose: deal.expectedClose ? iso(deal.expectedClose) : "" } : {},
    onSave: async ({ owner, ...v }) => {
      const body = { ...v, ...personParts(owner) };
      ["segment", "expectedClose"].forEach((k) => !body[k] && delete body[k]);
      if (body.value === "") body.value = 0;
      if (deal) await api.put(`/api/deals/${deal._id}`, body);
      else await api.post("/api/deals", body);
      ui.toast(deal ? "Deal updated" : "Deal created");
      done?.();
    },
  });
}

export function followUpForm(ui, kind, record, done) {
  ui.form({
    title: "Schedule follow-up", sub: record.name || record.dealName,
    fields: [{ k: "followUpDate", l: "Follow-up date & time", t: "datetime", req: true, s2: true }],
    onSave: async (v) => { await api.patch(`/api/${kind}/${record._id}/follow-up`, v); ui.toast("Follow-up scheduled"); done?.(); },
  });
}
