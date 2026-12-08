import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api, getToken, onUnauthorized, setToken } from "../api/client.js";
import { useToast } from "./ToastContext.jsx";

// Holds "who is logged in" for the whole app.
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  // If any request comes back 401 (token expired or deleted), log out cleanly
  useEffect(() => {
    onUnauthorized(() => {
      setToken(null);
      setUser(null);
      toast("Your session expired. Please log in again.", "error");
    });
  }, [toast]);

  // On first load, if a token is saved, ask Django who it belongs to
  useEffect(() => {
    if (!getToken()) return;
    api
      .get("/auth/me/")
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api.post("/auth/login/", { username, password }, { auth: false });
    setToken(data.token);
    setUser(data.user);
  }, []);

  const register = useCallback(async (form) => {
    const data = await api.post("/auth/register/", form, { auth: false });
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout/");
    } catch {
      /* even if the server is down we still log out locally */
    }
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
