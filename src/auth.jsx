import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, token, setUnauthorizedHandler } from "./api/client.js";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!token.get());

  const refresh = useCallback(async () => {
    if (!token.get()) { setUser(null); setLoading(false); return null; }
    try {
      const { user } = await api.get("/api/auth/me");
      setUser(user);
      return user;
    } catch (e) {
      if (e.status === 401 || e.status === 403) { token.set(null); setUser(null); }
      return null;
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { setUnauthorizedHandler(() => { token.set(null); setUser(null); }); refresh(); }, [refresh]);

  const signIn = async (t) => { token.set(t); setLoading(true); return refresh(); };
  const signOut = async () => {
    try { await api.post("/api/auth/logout"); } catch { /* token is dropped either way */ }
    token.set(null); setUser(null);
  };

  const isOwner = user?.accountType === "owner";
  const level = user?.role?.accessLevel;
  const isAdmin = isOwner || level === "Admin";
  const isMgr = isAdmin || level === "Manager";
  /** can("leads", "write") — owners can do everything; members follow their role permissions. */
  const can = (module, action = "read") =>
    isAdmin || !!user?.permissions?.find((p) => p.module.toLowerCase() === module.toLowerCase())?.permission?.[action];
  /** Nav flags from the prototype: o = owner/admin, m = manager+, e = team member */
  const canSee = (flag) => !flag || (flag === "o" && isAdmin) || (flag === "m" && isMgr) || (flag === "e" && !isOwner);
  const roleLabel = isOwner ? "Owner" : user?.role?.name || "Member";

  return <Ctx.Provider value={{ user, loading, signIn, signOut, refresh, isOwner, isAdmin, isMgr, can, canSee, roleLabel }}>{children}</Ctx.Provider>;
}
