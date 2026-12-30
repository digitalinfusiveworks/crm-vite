import logo from "../assets/logo.svg";
import logoMark from "../assets/logo-mark.svg";
import { Component, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Avatar, Btn, Icon, IconBtn, Menu, useUI } from "./ui.jsx";
import { NAV, WS_NAV, ALL_ITEMS, itemFor } from "../nav.js";
import { useAuth } from "../auth.jsx";
import { api } from "../api/client.js";
import { punch } from "../api/geo.js";
import { ft } from "../lib.js";

const HIT_ROUTE = { lead: "/leads/", deal: "/deals/", employee: "/employees/" };

function Search({ onClose }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState([]);
  const nav = useNavigate();
  const { canSee } = useAuth();
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => api.get("/api/search", { q, limit: 6 }).then((r) => setHits(r.results || [])).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  const pages = ALL_ITEMS.filter((i) => canSee(i[3]) && (!q || i[2].toLowerCase().includes(q.toLowerCase()))).slice(0, q ? 6 : 10);
  const go = (to) => { onClose(); nav(to); };
  const records = hits.filter((h) => HIT_ROUTE[String(h.type).toLowerCase().replace(/s$/, "")]);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="md cmdk" role="dialog" aria-label="Search">
        <div className="q"><Icon n="search" /><input autoFocus placeholder="Search leads, deals, employees, pages…" value={q} onChange={(e) => setQ(e.target.value)} /><kbd>Esc</kbd></div>
        <div className="rs">
          {records.length ? <div className="gh">Records</div> : null}
          {records.map((h) => <div className="r" key={h.type + h.id} onClick={() => go(HIT_ROUTE[String(h.type).toLowerCase().replace(/s$/, "")] + h.id)}><Icon n="user" /><b style={{ fontWeight: 550 }}>{h.title}</b><span>{h.subtitle}</span></div>)}
          {pages.length ? <div className="gh">Pages</div> : null}
          {pages.map((p) => <div className="r" key={p[0]} onClick={() => go(p[0])}><Icon n={p[1]} /><b style={{ fontWeight: 550 }}>{p[2]}</b></div>)}
        </div>
      </div>
    </div>
  );
}

/** Header check in / check out — only team members punch attendance. */
function PunchButton() {
  const { user } = useAuth();
  const ui = useUI();
  const [att, setAtt] = useState(undefined);
  const load = () => api.get("/api/attendance/today").then((r) => setAtt(r.attendance)).catch(() => setAtt(null));
  const path = useLocation().pathname;
  useEffect(() => { if (user.accountType === "member") load(); }, [user.accountType, path]);
  if (user.accountType !== "member" || att === undefined) return null;
  const doPunch = async (kind) => { await punch(kind); await load(); window.dispatchEvent(new Event("attendance:changed")); };
  if (!att) return <Btn kind="sm p" icon="clock" onClick={() => ui.run(() => doPunch("checkin"), "Checked in")}>Check in</Btn>;
  if (att.checkOut) return <Btn kind="sm hide-m" icon="clock" disabled>Checked out</Btn>;
  return <Btn kind="sm" icon="clock" onClick={() => ui.confirm({ title: "Check out now?", text: `You checked in at ${ft(att.checkIn)}.`, yes: "Check out", onYes: async () => { await doPunch("checkout"); ui.toast("Checked out"); } })}>Check out · {ft(att.checkIn)}</Btn>;
}

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    return this.state.error ? <div className="card" role="alert" data-crash style={{ padding: 20 }}>Something went wrong on this page: {this.state.error.message}</div> : this.props.children;
  }
}

export default function Shell({ denied }) {
  const { user, canSee, signOut, roleLabel } = useAuth();
  const ui = useUI();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const item = itemFor(pathname);
  const [mod, setMod] = useState(item?.[4] === "hrms" ? "hrms" : "crm");
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState({});
  const [search, setSearch] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => { if (item && item[4] !== "ws") setMod(item[4]); setOpen(false); setSearch(false); document.title = (item ? item[2] + " · " : "") + "Digital Infusive"; document.querySelector(".main")?.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { if (!user.firstLogin) api.get("/api/notifications/unread-count").then((r) => setUnread(r.unreadCount)).catch(() => {}); }, [pathname]);
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);

  const module = NAV.find((m) => m.key === mod);
  const company = user.companyName || user.company?.name || "My workspace";
  const link = ([to, icon, label, flag]) =>
    canSee(flag) ? <Link key={to} className={`nav-l ${item?.[0] === to ? "on" : ""}`} to={to}><Icon n={icon} /><span>{label}</span></Link> : null;
  const group = (g, key) => {
    if (!g.items.some((i) => canSee(i[3]))) return null;
    return (
      <div key={key}>
        <div className={`nav-h ${closed[key] ? "closed" : ""}`} onClick={() => setClosed({ ...closed, [key]: !closed[key] })}>{g.n}<Icon n="chev" /></div>
        <div className={`nav-g ${closed[key] ? "closed" : ""}`}>{g.items.map(link)}</div>
      </div>
    );
  };
  const toggleTheme = () => {
    const d = document.documentElement;
    d.dataset.theme = d.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", d.dataset.theme);
  };
  const profileItems = [
    { label: "My profile", icon: "user", fn: () => nav("/profile") },
    { label: mod === "crm" ? "Switch to HRMS" : "Switch to CRM", icon: "grid", fn: () => nav(mod === "crm" ? "/hrms" : "/crm") },
    { label: "Toggle theme", icon: "moon", fn: toggleTheme },
    { label: "Sign out", icon: "logout", danger: true, fn: () => ui.confirm({ title: "Sign out?", yes: "Sign out", onYes: async () => { await signOut(); nav("/login"); } }) },
  ];

  return (
    <div className={`app ${open ? "open" : ""}`}>
      <aside className="side" aria-label="Sidebar">
        <div className="brand"><img className="brand-img" src={logo} alt="Digital Infusive" /></div>
        <div className="ws"><Avatar name={company} /><div><b>{company}</b><span>{roleLabel}</span></div></div>
        <div className="prod" role="tablist" aria-label="Product">
          {NAV.map((m) => <button key={m.key} type="button" role="tab" className={mod === m.key ? "on" : ""} onClick={() => { setMod(m.key); nav(m.home[0]); }}><Icon n={m.ic} />{m.label}</button>)}
        </div>
        <nav className="nav">
          {link(["/welcome", "home", "Home"])}
          {link(module.home)}
          {module.groups.map((g) => group(g, mod + g.n))}
          {WS_NAV.map((g) => group(g, "ws" + g.n))}
        </nav>
        <div className="side-foot">
          <div className="me-card"><Avatar name={user.name} /><div style={{ flex: 1, minWidth: 0 }}><b>{user.name}</b><span>{user.jobTitle || roleLabel}</span></div><Menu items={profileItems} label="Account menu" /></div>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <header className="top">
        <button type="button" className="ib burger" aria-label="Open menu" onClick={() => setOpen(true)}><Icon n="menu" /></button>
        <img className="logo" src={logoMark} alt="Digital Infusive" />
        <div className="tcrumb">{pathname === "/welcome" ? <b>Home</b> : <><span>{item?.[4] === "ws" ? "Workspace" : module.label}</span><Icon n="chevr" /><b>{item?.[2] || "Details"}</b></>}</div>
        <div className="top-r">
          <div className="srch" role="button" aria-label="Search" onClick={() => setSearch(true)}><Icon n="search" /><span>Search people, leads, deals…</span><kbd>⌘K</kbd></div>
          <PunchButton />
          <IconBtn icon="moon" label="Toggle theme" onClick={toggleTheme} />
          <button type="button" className="ib" aria-label="Notifications" onClick={() => nav("/notifications")}><Icon n="bell" />{unread ? <span className="dot">{unread}</span> : null}</button>
          <Menu items={profileItems} label="Profile menu" />
        </div>
      </header>
      <main className="main"><div className="page"><Boundary key={pathname}>{denied || <Outlet />}</Boundary></div></main>
      <nav className="bnav" aria-label="Primary">
        <Link to="/welcome" className={pathname === "/welcome" ? "on" : ""}><Icon n="home" />Home</Link>
        <Link to="/crm" className={mod === "crm" && pathname !== "/welcome" ? "on" : ""}><Icon n="users" />CRM</Link>
        <Link to="/hrms" className={mod === "hrms" && pathname !== "/welcome" ? "on" : ""}><Icon n="brief" />HRMS</Link>
        <button type="button" onClick={() => setSearch(true)}><Icon n="search" />Search</button>
        <button type="button" onClick={() => setOpen(true)}><Icon n="menu" />Menu</button>
      </nav>
      {search ? <Search onClose={() => setSearch(false)} /> : null}
    </div>
  );
}
