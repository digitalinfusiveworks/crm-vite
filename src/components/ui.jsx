import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { IC } from "./icons.js";
import { avc, initials, toneOf, cap } from "../lib.js";

export const Icon = ({ n, className = "" }) => (
  <svg className={`i ${className}`} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: IC[n] || IC.grid }} />
);
export const Avatar = ({ name, sm }) => <span className={`av ${sm ? "sm" : ""}`} style={{ background: avc(name) }} title={name}>{initials(name)}</span>;
export const Who = ({ name, sub }) => (
  <div className="who"><Avatar name={name} sm /><div><b>{name || "—"}</b>{sub ? <span>{sub}</span> : null}</div></div>
);
export const Badge = ({ s, label, tone }) =>
  s || label ? <span className={`b ${tone ?? toneOf(s)}`}>{label ?? (String(s).match(/[a-z]/) && !String(s).includes("_") ? s : cap(s))}</span> : <span className="muted">—</span>;

export const Btn = ({ icon, children, kind = "", ...p }) => (
  <button type="button" className={`btn ${kind}`} {...p}>{icon ? <Icon n={icon} /> : null}{children}</button>
);
export const IconBtn = ({ icon, label, ...p }) => (
  <button type="button" className="ib" aria-label={label} title={label} {...p}><Icon n={icon} /></button>
);
export const Card = ({ title, sub, acts, np, className = "", children }) => (
  <div className={`card ${className}`}>
    {title ? <div className="card-h"><h2>{title}{sub ? <span className="sub"> {sub}</span> : null}</h2>{acts}</div> : null}
    <div className={`card-b ${np ? "np" : ""}`}>{children}</div>
  </div>
);
const KT = { checkc: "k2", award: "k2", check: "k2", trend: "k2", alert: "k5", x: "k5", clock: "k3", cal: "k3", note: "k3", brief: "k4", rupee: "k4", receipt: "k4", percent: "k4", globe: "k4" };
export function Kpi({ label, value, sub, icon, to }) {
  const body = (
    <>
      <div className="l">{icon ? <span className="kic"><Icon n={icon} /></span> : null}{label}</div>
      <div className="v">{value}</div>
      {sub ? <div className="d">{sub}</div> : null}
    </>
  );
  return to ? <Link className={`kpi cl ${KT[icon] || ""}`} to={to} style={{ color: "inherit", textDecoration: "none" }}>{body}</Link> : <div className={`kpi ${KT[icon] || ""}`}>{body}</div>;
}
export const PageHead = ({ title, sub, children, crumb }) => (
  <div className="ph">
    <div className="t">{crumb ? <div className="crumb">{crumb}</div> : null}<h1>{title}</h1>{sub ? <p>{sub}</p> : null}</div>
    <div className="acts">{children}</div>
  </div>
);
export const Empty = ({ text = "Nothing here yet", icon = "inbox" }) => <div className="empty"><Icon n={icon} /><div>{text}</div></div>;
export const Loading = () => <div className="loading"><span className="spin" />Loading…</div>;
export const ErrorBox = ({ error, retry }) => (
  <div className="banner" role="alert"><Icon n="alert" /><span style={{ flex: 1 }}>{error.message}</span>{retry ? <Btn kind="sm" onClick={retry}>Retry</Btn> : null}</div>
);
/** Renders spinner / error / content for a useApi() result. */
export function Load({ q, children }) {
  if (q.loading && !q.data) return <Loading />;
  if (q.error && !q.data) return <ErrorBox error={q.error} retry={q.reload} />;
  return <>{q.error ? <ErrorBox error={q.error} retry={q.reload} /> : null}{children(q.data)}</>;
}
export const Tabs = ({ tabs, value, onChange }) => (
  <div className="tabs" role="tablist">
    {tabs.map(([k, l, n]) => (
      <button key={k} role="tab" type="button" className={k === value ? "on" : ""} onClick={() => onChange(k)}>
        {l}{n != null ? <span className="cnt">{n}</span> : null}
      </button>
    ))}
  </div>
);
export const Seg = ({ options, value, onChange }) => (
  <div className="seg">
    {options.map(([k, l, icon]) => (
      <button key={k} type="button" className={k === value ? "on" : ""} onClick={() => onChange(k)}>{icon ? <Icon n={icon} /> : null}{l}</button>
    ))}
  </div>
);

/* ---------- popup menu ---------- */
export function Menu({ items, trigger, label = "Actions" }) {
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const pop = useRef(null);
  const list = (items || []).filter(Boolean);
  useEffect(() => {
    if (!pos) return;
    const out = (e) => { if (!pop.current?.contains(e.target) && !btn.current?.contains(e.target)) setPos(null); };
    const esc = (e) => e.key === "Escape" && setPos(null);
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, [pos]);
  if (!list.length) return null;
  const open = (e) => {
    e.stopPropagation();
    if (pos) return setPos(null);
    const r = btn.current.getBoundingClientRect();
    const h = list.length * 36 + 12;
    setPos({ right: Math.max(8, window.innerWidth - r.right), top: r.bottom + h > window.innerHeight ? Math.max(8, r.top - h) : r.bottom + 4 });
  };
  return (
    <>
      <button type="button" ref={btn} className={trigger ? "btn" : "ib"} aria-label={label} onClick={open}>{trigger || <Icon n="more" />}</button>
      {pos ? createPortal(
        <div className="pop" ref={pop} style={pos} onClick={(e) => e.stopPropagation()}>
          {list.map((it, i) => (
            <button key={i} type="button" className={`mi ${it.danger ? "d" : ""}`} onClick={() => { setPos(null); it.fn(); }}>
              {it.icon ? <Icon n={it.icon} /> : null}<span style={{ flex: 1 }}>{it.label}</span>
            </button>
          ))}
        </div>, document.body) : null}
    </>
  );
}

/* ---------- overlays, confirm, form drawer, toasts ---------- */
export function Overlay({ title, sub, drawer, size = "", onClose, footer, children }) {
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div className={`ov ${drawer ? "dr" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${drawer ? "drw" : "md"} ${size}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="md-h">
          <div style={{ flex: 1 }}><h2>{title}</h2>{sub ? <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{sub}</div> : null}</div>
          <IconBtn icon="x" label="Close" onClick={onClose} />
        </div>
        <div className="md-b" style={drawer ? { flex: 1 } : undefined}>{children}</div>
        {footer ? <div className="md-f">{footer}</div> : null}
      </div>
    </div>, document.body);
}

const optPairs = (o) => (o || []).map((x) => (Array.isArray(x) ? x : [x, x]));

/** fields: { k, l, t: text|email|tel|number|password|date|time|datetime|month|select|multi|textarea|check|file, req, opts, s2, hint, ph, min, max, show(values) } */
export function Fields({ fields, values, set, errors = {} }) {
  return (
    <div className="fg">
      {fields.filter((f) => !f.show || f.show(values)).map((f) => {
        const v = values[f.k] ?? "";
        const id = "f_" + f.k;
        if (f.t === "check")
          return (
            <div key={f.k} className={`f ${f.s2 ? "s2" : ""}`}>
              <label className="row" style={{ fontWeight: 500, color: "var(--text)" }}>
                <span className="sw"><input type="checkbox" checked={!!values[f.k]} onChange={(e) => set(f.k, e.target.checked)} /><span /></span>{f.l}
              </label>
            </div>
          );
        let inp;
        if (f.t === "select")
          inp = (
            <select id={id} className="in" value={v} onChange={(e) => set(f.k, e.target.value)}>
              <option value="">—</option>
              {optPairs(f.opts).map(([val, l]) => <option key={val} value={val}>{l}</option>)}
            </select>
          );
        else if (f.t === "multi")
          inp = (
            <div style={{ maxHeight: 180, overflow: "auto", border: "1px solid var(--border-2)", borderRadius: 9, padding: "8px 11px" }}>
              {optPairs(f.opts).map(([val, l]) => (
                <label key={val} className="row" style={{ fontWeight: 500, padding: "3px 0" }}>
                  <input type="checkbox" checked={(values[f.k] || []).includes(val)} onChange={(e) => set(f.k, e.target.checked ? [...(values[f.k] || []), val] : (values[f.k] || []).filter((x) => x !== val))} />{l}
                </label>
              ))}
              {!f.opts?.length ? <span className="muted">No options available</span> : null}
            </div>
          );
        else if (f.t === "textarea") inp = <textarea id={id} className="in" placeholder={f.ph} value={v} onChange={(e) => set(f.k, e.target.value)} />;
        else if (f.t === "file") inp = <input id={id} className="in" type="file" accept={f.accept} style={{ paddingTop: 8 }} onChange={(e) => set(f.k, e.target.files[0])} />;
        else
          inp = <input id={id} className="in" type={f.t === "datetime" ? "datetime-local" : f.t || "text"} placeholder={f.ph} min={f.min} max={f.max} step={f.t === "number" ? "any" : undefined} value={v} readOnly={f.ro} onChange={(e) => set(f.k, e.target.value)} />;
        return (
          <div key={f.k} className={`f ${f.s2 || f.t === "textarea" || f.t === "multi" ? "s2" : ""} ${errors[f.k] ? "bad" : ""}`}>
            <label htmlFor={id}>{f.l}{f.req ? <i> *</i> : null}</label>
            {inp}
            {f.hint ? <span className="hint">{f.hint}</span> : null}
            <span className="err">{errors[f.k]}</span>
          </div>
        );
      })}
    </div>
  );
}

export function validate(fields, values) {
  const errors = {};
  const out = {};
  for (const f of fields) {
    if (f.show && !f.show(values)) continue;
    let v = values[f.k];
    if (typeof v === "string") v = v.trim();
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
    if (f.req && empty) errors[f.k] = `${f.l} is required`;
    else if (!empty && f.t === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) errors[f.k] = "Enter a valid email address";
    if (f.t === "number" && !empty) v = Number(v);
    if (f.t === "datetime" && !empty) v = new Date(v).toISOString();
    if (f.t === "check") v = !!v;
    out[f.k] = v;
  }
  return { errors, out };
}

function FormDrawer({ title, sub, fields, values, onSave, saveLabel = "Save", size, onClose }) {
  const [vals, setVals] = useState(() => {
    const init = { ...(values || {}) };
    fields.forEach((f) => { if (init[f.k] === undefined && f.def !== undefined) init[f.k] = f.def; });
    return init;
  });
  const [errors, setErrors] = useState({});
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setVals((s) => ({ ...s, [k]: v }));
  const submit = async (e) => {
    e?.preventDefault();
    const { errors, out } = validate(fields, vals);
    setErrors(errors); setFailed("");
    if (Object.keys(errors).length) return;
    setBusy(true);
    try { await onSave(out); onClose(); }
    catch (err) { setFailed(err.message); if (err.data?.field) setErrors({ [err.data.field]: err.message }); }
    finally { setBusy(false); }
  };
  return (
    <Overlay title={title} sub={sub} drawer size={size} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="p" icon="check" onClick={submit} disabled={busy}>{busy ? "Saving…" : saveLabel}</Btn></>}>
      {failed ? <div className="banner" role="alert"><Icon n="alert" /><span>{failed}</span></div> : null}
      <form onSubmit={submit} noValidate><Fields fields={fields} values={vals} set={set} errors={errors} /><button type="submit" hidden /></form>
    </Overlay>
  );
}

function Confirm({ title, text, yes = "Confirm", danger, input, required, onYes, onClose }) {
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const go = async () => {
    if (required && !val.trim()) return setFailed(`${input} is required`);
    setBusy(true); setFailed("");
    try { await onYes(val.trim()); onClose(); }
    catch (e) { setFailed(e.message); setBusy(false); }
  };
  return (
    <Overlay title={title} size="sm" onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind={danger ? "dp" : "p"} disabled={busy} onClick={go}>{yes}</Btn></>}>
      {text ? <p style={{ margin: "0 0 12px", color: "var(--text-2)" }}>{text}</p> : null}
      {input ? <div className="f"><label>{input}</label><textarea className="in" value={val} onChange={(e) => setVal(e.target.value)} /></div> : null}
      {failed ? <p style={{ color: "var(--bad)", margin: "8px 0 0" }}>{failed}</p> : null}
    </Overlay>
  );
}

const UICtx = createContext(null);
export const useUI = () => useContext(UICtx);

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [layer, setLayer] = useState(null);
  const location = useLocation();
  useEffect(() => setLayer(null), [location.pathname]);
  const close = useCallback(() => setLayer(null), []);
  const toast = useCallback((msg, tone = "ok") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bad" ? 5000 : 3000);
  }, []);
  const api = useRef(null);
  api.current = {
    toast, close,
    form: (props) => setLayer({ type: "form", props, id: Math.random() }),
    confirm: (props) => setLayer({ type: "confirm", props, id: Math.random() }),
    /** Run an API action, toast the outcome, then refresh. */
    run: async (fn, ok, after) => {
      try { const r = await fn(); if (ok) toast(ok); after && (await after(r)); return r; }
      catch (e) { toast(e.message, "bad"); return null; }
    },
  };
  return (
    <UICtx.Provider value={api.current}>
      {children}
      {layer?.type === "form" ? <FormDrawer key={layer.id} {...layer.props} onClose={close} /> : null}
      {layer?.type === "confirm" ? <Confirm key={layer.id} {...layer.props} onClose={close} /> : null}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}><Icon n={t.tone === "bad" ? "alert" : "checkc"} /><span>{t.msg}</span></div>)}
      </div>
    </UICtx.Provider>
  );
}
