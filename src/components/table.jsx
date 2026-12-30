import { useMemo, useState } from "react";
import { Btn, Empty, Icon, Menu } from "./ui.jsx";
import { saveBlob } from "../api/client.js";

const rid = (r) => r._id || r.id;

/**
 * Search, filters, sorting, paging, bulk selection and CSV export — same behaviour as the prototype's table.
 * cols: [{ k, l, r(row), v(row) -> plain value, num, sort:false }]
 */
export function DataTable({ rows = [], cols, search, ph = "Search…", filters = [], actions, bulk, onRow, tools, name = "export", emptyText, noToolbar, pageSize = 10 }) {
  const [q, setQ] = useState("");
  const [f, setF] = useState({});
  const [sort, setSort] = useState(null);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState([]);
  const valueOf = (c, r) => (c.v ? c.v(r) : r[c.k]);

  const shown = useMemo(() => {
    let out = rows;
    if (q) {
      const s = q.toLowerCase();
      out = out.filter((r) => (search ? search.map((k) => r[k]) : cols.map((c) => valueOf(c, r))).some((x) => String(x ?? "").toLowerCase().includes(s)));
    }
    for (const flt of filters) if (f[flt.k]) out = out.filter((r) => String((flt.v ? flt.v(r) : r[flt.k]) ?? "") === f[flt.k]);
    if (sort) {
      const c = cols.find((c) => c.k === sort.k);
      out = [...out].sort((a, b) => {
        const x = valueOf(c, a) ?? "", y = valueOf(c, b) ?? "";
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
      });
    }
    return out;
  }, [rows, q, f, sort, cols, filters, search]);

  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const p = Math.min(page, pages);
  const view = shown.slice((p - 1) * pageSize, p * pageSize);
  const allOn = view.length > 0 && view.every((r) => sel.includes(rid(r)));

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [cols.map((c) => esc(c.l)).join(","), ...shown.map((r) => cols.map((c) => esc(valueOf(c, r))).join(","))].join("\n");
    saveBlob(new Blob([csv], { type: "text/csv" }), name + ".csv");
  };

  return (
    <div className="card mb">
      {!noToolbar ? (
        <div className="tb">
          <label className="in s"><Icon n="search" /><input placeholder={ph} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search" /></label>
          {filters.map((flt) => (
            <select key={flt.k} className="in" aria-label={flt.l} value={f[flt.k] || ""} onChange={(e) => { setF({ ...f, [flt.k]: e.target.value }); setPage(1); }}>
              <option value="">{flt.l}: All</option>
              {flt.opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
            </select>
          ))}
          <span className="sp" />
          {tools}
          <Btn kind="sm g" icon="download" onClick={exportCsv}>Export</Btn>
        </div>
      ) : null}
      {bulk && sel.length ? (
        <div className="bulk">{sel.length} selected<span className="sp" />
          {bulk.map((b) => <Btn key={b.label} kind={`sm ${b.danger ? "d" : ""}`} icon={b.icon} onClick={() => b.fn(sel, () => setSel([]))}>{b.label}</Btn>)}
          <Btn kind="sm g" onClick={() => setSel([])}>Clear</Btn>
        </div>
      ) : null}
      <div className="tw rt">
        <table className="t">
          <thead>
            <tr>
              {bulk ? <th className="ck"><input type="checkbox" aria-label="Select all" checked={allOn} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...view.map(rid)])] : sel.filter((id) => !view.some((r) => rid(r) === id)))} /></th> : null}
              {cols.map((c) => (
                <th key={c.k} className={`${c.sort !== false ? "s" : ""} ${sort?.k === c.k ? "on" : ""} ${c.num ? "num" : ""}`}
                  onClick={c.sort === false ? undefined : () => setSort({ k: c.k, dir: sort?.k === c.k ? -sort.dir : 1 })}>
                  {c.l}{c.sort !== false ? <span className="ar">{sort?.k === c.k ? (sort.dir > 0 ? "↑" : "↓") : "↕"}</span> : null}
                </th>
              ))}
              {actions ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={rid(r) || i} className={`${onRow ? "cl" : ""} ${sel.includes(rid(r)) ? "sel" : ""}`}
                onClick={onRow ? (e) => !e.target.closest("button,a,input,select,.ra") && onRow(r) : undefined}>
                {bulk ? <td className="ck"><input type="checkbox" aria-label="Select row" checked={sel.includes(rid(r))} onChange={(e) => setSel(e.target.checked ? [...sel, rid(r)] : sel.filter((x) => x !== rid(r)))} /></td> : null}
                {cols.map((c) => <td key={c.k} data-label={c.l} className={c.num ? "num" : ""}>{c.r ? c.r(r) : valueOf(c, r) ?? "—"}</td>)}
                {actions ? <td className="ra-c" style={{ width: "1%" }}><div className="ra"><Menu items={actions(r)} /></div></td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!shown.length ? <Empty text={rows.length ? "No records match your filters" : emptyText || "No records yet"} icon="search" /> : null}
      <div className="pg">
        <span>{shown.length ? (p - 1) * pageSize + 1 : 0}–{Math.min(shown.length, p * pageSize)} of {shown.length}</span>
        <span className="sp" />
        <Btn kind="sm" icon="chevl" disabled={p <= 1} onClick={() => setPage(p - 1)}>Prev</Btn>
        <span>Page {p} / {pages}</span>
        <Btn kind="sm" disabled={p >= pages} onClick={() => setPage(p + 1)}>Next<Icon n="chevr" /></Btn>
      </div>
    </div>
  );
}
