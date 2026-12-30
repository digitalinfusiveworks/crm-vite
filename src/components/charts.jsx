import { Empty } from "./ui.jsx";
import { pct, sum } from "../lib.js";

export const SER = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)", "var(--s8)"];

export function HBars({ items, fmt = (v) => v }) {
  if (!items.length) return <Empty text="No data yet" />;
  const max = Math.max(1, ...items.map((i) => i.v));
  return (
    <div className="col" style={{ gap: 9 }}>
      {items.map((it) => (
        <div key={it.l} title={`${it.l}: ${fmt(it.v)}`}>
          <div className="row" style={{ fontSize: 12, marginBottom: 4 }}>
            <span className="t2" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.l}</span>
            <b className="num">{fmt(it.v)}</b>
          </div>
          <div className="bar"><i style={{ width: `${(it.v / max) * 100}%`, background: it.c || "var(--accent)" }} /></div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ items, size = 120, fmt = (v) => v }) {
  const total = sum(items, (i) => i.v);
  if (!total) return <Empty text="No data yet" />;
  const c = 2 * Math.PI * 50;
  let off = 0;
  return (
    <div className="donut-w">
      <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label="Donut chart">
        {items.map((it, j) => {
          const len = (it.v / total) * c, o = off; off += len;
          return <circle key={it.l} r="50" cx="60" cy="60" fill="none" stroke={it.c || SER[j % 8]} strokeWidth="16" strokeDasharray={`${Math.max(0, len - (items.length > 1 ? 2 : 0))} ${c}`} strokeDashoffset={-o} transform="rotate(-90 60 60)"><title>{`${it.l}: ${fmt(it.v)} (${pct(it.v, total)}%)`}</title></circle>;
        })}
        <text x="60" y="64" textAnchor="middle" style={{ fontSize: 17, fontWeight: 700, fill: "var(--text)" }}>{fmt(total)}</text>
      </svg>
      <div className="lg">{items.map((it, j) => <span key={it.l}><i style={{ background: it.c || SER[j % 8] }} />{it.l}<b>{fmt(it.v)}</b></span>)}</div>
    </div>
  );
}

export function Kanban({ stages, items, stageOf, render, onMove, sumOf }) {
  return (
    <div className="kb">
      {stages.map((s) => {
        const its = items.filter((i) => stageOf(i) === s.k);
        return (
          <div className="kc" key={s.k}>
            <div className="kc-h"><span className="dt" style={{ background: s.c || "var(--text-3)" }} />{s.l} <span className="n">{its.length}</span>{sumOf ? <span className="sum">{sumOf(its)}</span> : null}</div>
            <div className="kc-b"
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("over"); }}
              onDragLeave={(e) => e.currentTarget.classList.remove("over")}
              onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove("over"); const id = e.dataTransfer.getData("text/plain"); const it = items.find((i) => i._id === id); if (it && stageOf(it) !== s.k) onMove(it, s.k); }}>
              {its.map((i) => <div className="kd" key={i._id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", i._id)}>{render(i)}</div>)}
              {!its.length ? <div className="muted center" style={{ fontSize: 11.5, padding: "14px 0" }}>Drop here</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
