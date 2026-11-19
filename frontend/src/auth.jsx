import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = localStorage.getItem("userId");
    if (!localStorage.getItem("token") || !id) {
      setReady(true);
      return;
    }
    api("GET", "/users/" + id)
      .then(setUser)
      .catch(() => localStorage.clear())
      .finally(() => setReady(true));
  }, []);

  async function login(email, password) {
    const data = await api("POST", "/auth/login", { email, password });
    const payload = JSON.parse(atob(data.accessToken.split(".")[1]));
    localStorage.setItem("token", data.accessToken);
    localStorage.setItem("userId", payload.sub);
    setUser(await api("GET", "/users/" + payload.sub));
  }

  function logout() {
    localStorage.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login, logout, setUser }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
