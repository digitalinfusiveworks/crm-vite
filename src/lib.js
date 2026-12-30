export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const valid = (d) => d && !isNaN(new Date(d));
export const fd = (d) => { if (!valid(d)) return "—"; d = new Date(d); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
export const fds = (d) => { if (!valid(d)) return "—"; d = new Date(d); return `${d.getDate()} ${MON[d.getMonth()]}`; };
export const ft = (d) => (valid(d) ? new Date(d).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—");
export const fdt = (d) => (valid(d) ? `${fds(d)}, ${ft(d)}` : "—");
export const rel = (d) => {
  if (!valid(d)) return "—";
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 0) return fds(d);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  if (s < 604800) return Math.floor(s / 86400) + "d ago";
  return fds(d);
};
const pad = (n) => String(n).padStart(2, "0");
export const iso = (d = new Date()) => { if (!valid(d)) return ""; d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const isoDT = (d) => { if (!valid(d)) return ""; d = new Date(d); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const month = (d = new Date()) => iso(d).slice(0, 7);
export const money = (n, c = "INR") => {
  if (n === undefined || n === null || n === "") return "—";
  try { return new Intl.NumberFormat(c === "INR" ? "en-IN" : "en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(Number(n)); }
  catch { return String(n); }
};
export const moneyK = (n) => {
  n = Number(n) || 0;
  const a = Math.abs(n);
  if (a >= 1e7) return "₹" + (n / 1e7).toFixed(2) + " Cr";
  if (a >= 1e5) return "₹" + (n / 1e5).toFixed(1) + " L";
  if (a >= 1e3) return "₹" + (n / 1e3).toFixed(1) + "K";
  return "₹" + Math.round(n);
};
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const sum = (arr, f = (x) => x) => (arr || []).reduce((a, x) => a + (Number(f(x)) || 0), 0);
export const cap = (s) => String(s || "").replace(/[_-]/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
export const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const AVC = ["#6047e8", "#1b64be", "#0a8a3a", "#c2410c", "#be185d", "#0f766e", "#7c3aed", "#b45309", "#475569", "#2563eb"];
export const avc = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };

const TONE = {
  ok: ["active", "approved", "paid", "won", "converted", "qualified", "completed", "done", "present", "published", "hired", "resolved", "verified", "interested", "locked", "offer_accepted", "checked out"],
  warn: ["pending", "submitted", "under_review", "in_progress", "partially_paid", "follow-up scheduled", "calculated", "scheduled", "on_hold", "half_day", "late", "attempted to contact", "contacted", "pre-qualified", "neg", "prop", "qual", "correction_required", "paused", "onboarding_in_progress", "submitted_for_verification", "medium", "high", "warm", "confirmed", "on route", "in meeting", "checked in", "resubmitted"],
  bad: ["rejected", "overdue", "lost", "lost lead", "junk lead", "not qualified", "absent", "cancelled", "failed", "urgent", "withdrawn", "duplicate", "inactive", "suspended", "hot", "no show", "closed"],
  info: ["new", "open", "lead", "assigned", "not contacted", "contact in future", "applied", "screening", "shortlisted", "interview_1", "interview_2", "offer", "wfh", "draft", "planned", "cold", "generated", "goal_setting", "self_assessment", "manager_review"],
};
export const toneOf = (s) => { const k = String(s || "").toLowerCase(); return Object.keys(TONE).find((t) => TONE[t].includes(k)) || ""; };

/** "User:<id>" / "TeamMember:<id>" <-> { ownerId, ownerModel } */
export const personParts = (v, idKey = "ownerId", modelKey = "ownerModel") => {
  if (!v) return {};
  const [model, id] = String(v).split(":");
  return { [idKey]: id, [modelKey]: model };
};
export const monthL = (d) => (valid(d) ? `${MON[new Date(d).getMonth()]} ${new Date(d).getFullYear()}` : "—");
