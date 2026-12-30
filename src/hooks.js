import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api/client.js";

/** Load data; re-runs when deps change. `reload()` refreshes without flashing the spinner. */
export function useApi(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reload = useCallback(async () => {
    const id = ++seq.current;
    try {
      const data = await fnRef.current();
      if (id === seq.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (id === seq.current) setState((s) => ({ data: s.data, error, loading: false }));
    }
  }, []);
  useEffect(() => { setState({ data: null, error: null, loading: true }); reload(); /* eslint-disable-next-line */ }, deps);
  return { ...state, reload };
}

/** Workspace owner + team members, as select options valued "Model:id". */
export function usePeople() {
  const { data } = useApi(() => api.get("/api/team").catch(() => null), []);
  const owner = data?.owner ? [{ id: data.owner._id, model: "User", name: data.owner.name }] : [];
  const members = (data?.members || []).filter((m) => !["suspended", "archived"].includes(m.status)).map((m) => ({ id: m._id, model: "TeamMember", name: m.name }));
  const people = [...owner, ...members];
  return { people, members: data?.members || [], options: people.map((p) => [`${p.model}:${p.id}`, p.name]) };
}
