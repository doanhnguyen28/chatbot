import Cookies from "js-cookie";
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";
import { disconnectSocket } from "../lib/socket";
import type { User } from "../lib/types";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!Cookies.get("token")) return setLoading(false);
    api
      .get("/auth/me")
      .then((r) => setUser(r.data.user))
      .catch(() => Cookies.remove("token"))
      .finally(() => setLoading(false));
  }, []);

  const login = (token: string, u: User) => {
    Cookies.set("token", token, { expires: 7 });
    setUser(u);
  };

  const logout = () => {
    Cookies.remove("token");
    disconnectSocket();
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}
